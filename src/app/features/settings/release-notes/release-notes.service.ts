import { Injectable, InjectionToken, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { currentClientInfo } from '@hau/core/app-update/client-info';
import bundledArchive from '../../../../assets/release-notes/index.json';
import { parseReleaseNotes, ReleaseClient, ReleaseNotesIndex } from './release-notes.model';

const MAX_ARCHIVE_LENGTH = 2_000_000;
const REQUEST_TIMEOUT_MS = 5000;

/** Set at the composition root only after the actual static HTTPS endpoint is verified. */
export const RELEASE_NOTES_ARCHIVE_URL = new InjectionToken<string | null>('RELEASE_NOTES_ARCHIVE_URL', {
  providedIn: 'root', factory: () => null,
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
      // Do not label the bundled web version as installed when native information is unavailable.
      return { platform, version: null, build: null };
    }
  },
});

function httpsArchiveUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
      ? url.href : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class ReleaseNotesService {
  private readonly configuredUrl = inject(RELEASE_NOTES_ARCHIVE_URL);
  private readonly request = inject(RELEASE_NOTES_FETCH);
  readonly identifyClient = inject(RELEASE_NOTES_CLIENT);
  private lastGood: ReleaseNotesIndex = parseReleaseNotes(bundledArchive) ?? { schemaVersion: 1, releases: [] };

  async load(): Promise<ReleaseNotesIndex> {
    const url = httpsArchiveUrl(this.configuredUrl);
    if (!url) return this.lastGood;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      // A public, static archive has no account context. Do not send API interceptors,
      // cookies, identifiers or auth headers; do not follow a redirect to another origin.
      const response = await this.request(url, {
        method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-cache',
        headers: { Accept: 'application/json' }, signal: controller.signal,
      });
      if (!response.ok || Number(response.headers.get('Content-Length') ?? '0') > MAX_ARCHIVE_LENGTH) return this.lastGood;
      const body = await response.text();
      if (body.length > MAX_ARCHIVE_LENGTH) return this.lastGood;
      const archive = parseReleaseNotes(JSON.parse(body) as unknown);
      if (archive) this.lastGood = archive;
    } catch {
      // Offline, invalid JSON or a failed fetch: fall back to the last validated archive.
    } finally {
      clearTimeout(timeout);
    }
    return this.lastGood;
  }
}