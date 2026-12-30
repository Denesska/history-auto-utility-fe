import { Injectable, InjectionToken, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { currentClientInfo } from '@hau/core/app-update/client-info';
import bundledArchive from '../../../../assets/release-notes/index.json';
import { environment } from '../../../../environments/environment';
import { RELEASE_NOTES_DELIVERY_CONFIG } from '../../../../environments/release-notes-delivery.generated';
import { isNonRegressingArchive, parsePublicReleaseNotes, ReleaseClient, ReleaseNotesIndex, RELEASE_NOTES_PUBLIC_URL } from './release-notes.model';

const MAX_ARCHIVE_BYTES = 2_000_000;
const REQUEST_TIMEOUT_MS = 5000;

/** Production only, generated at build time from independently signed delivery evidence. */
export const RELEASE_NOTES_ARCHIVE_URL = new InjectionToken<string | null>('RELEASE_NOTES_ARCHIVE_URL', {
  providedIn: 'root', factory: () => environment.production ? RELEASE_NOTES_DELIVERY_CONFIG.url : null,
});

type ArchiveFetch = (url: string, init: RequestInit) => Promise<Response>;
export const RELEASE_NOTES_FETCH = new InjectionToken<ArchiveFetch>('RELEASE_NOTES_FETCH', {
  providedIn: 'root', factory: () => (url, init) => globalThis.fetch(url, init),
});

export const RELEASE_NOTES_CLIENT = new InjectionToken<() => Promise<ReleaseClient>>('RELEASE_NOTES_CLIENT', {
  providedIn: 'root',
  factory: () => async () => {
    if (!Capacitor.isNativePlatform()) {
      return { platform: 'web', version: currentClientInfo().version, build: null };
    }
    const platform = Capacitor.getPlatform();
    if (platform !== 'android' && platform !== 'ios') return { platform: null, version: null, build: null };
    try {
      const installed = await App.getInfo();
      return { platform, version: installed.version || null, build: installed.build || null };
    } catch {
      return { platform, version: null, build: null };
    }
  },
});

/** Stream and bound bytes; Content-Length is optional and cannot be trusted alone. */
async function readArchive(response: Response, controller: AbortController): Promise<ReleaseNotesIndex | null> {
  if (controller.signal.aborted) return null;
  const length = response.headers.get('Content-Length');
  if (!response.ok || response.redirected || (response.url && response.url !== RELEASE_NOTES_PUBLIC_URL)
    || response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json'
    || (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_ARCHIVE_BYTES))
    || !response.body) {
    controller.abort();
    return null;
  }
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => undefined); };
  controller.signal.addEventListener('abort', cancel, { once: true });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (controller.signal.aborted) return null;
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_ARCHIVE_BYTES) {
        controller.abort();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    return parsePublicReleaseNotes(JSON.parse(body) as unknown);
  } finally {
    controller.signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

@Injectable({ providedIn: 'root' })
export class ReleaseNotesService {
  private readonly configuredUrl = inject(RELEASE_NOTES_ARCHIVE_URL);
  private readonly request = inject(RELEASE_NOTES_FETCH);
  readonly identifyClient = inject(RELEASE_NOTES_CLIENT);
  private lastGood: ReleaseNotesIndex = (environment.production
    ? parsePublicReleaseNotes(RELEASE_NOTES_DELIVERY_CONFIG.archive) : null)
    ?? parsePublicReleaseNotes(bundledArchive) ?? { schemaVersion: 1, releases: [] };

  async load(): Promise<ReleaseNotesIndex> {
    // Exact literal comparison disallows alternate origins, ports, credentials,
    // paths, search/hash, encoded aliases and insecure protocol.
    if (this.configuredUrl !== RELEASE_NOTES_PUBLIC_URL) return this.lastGood;
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<null>(resolve => {
      timeout = setTimeout(() => { resolve(null); controller.abort(); }, REQUEST_TIMEOUT_MS);
    });
    try {
      // Static archive requests have no account context: never go through the
      // authenticated API interceptors, cookies or redirected requests.
      const request = this.request(RELEASE_NOTES_PUBLIC_URL, {
        method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-cache',
        headers: { Accept: 'application/json' }, signal: controller.signal,
      }).then(response => readArchive(response, controller)).catch(() => null);
      const archive = await Promise.race([request, deadline]);
      // Late/parallel stale responses cannot replace a newer validated revision.
      if (archive && isNonRegressingArchive(this.lastGood, archive)) this.lastGood = archive;
    } catch {
      // Offline/unsupported/invalid response: retain the last verified fallback.
    } finally {
      clearTimeout(timeout);
    }
    return this.lastGood;
  }
}
