import { inject, Injectable, signal } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { PHOTO_SHARE_PLATFORM } from './photo-share.platform';

export interface SharePhoto {
  /** Full-size image URL (presigned, short-lived). */
  url: string;
  /** Stable id, used to match the photo with its fresh URL after an expiry. */
  id?: number;
  /** Base file name without extension. */
  name?: string;
}

export interface PhotoShareRequest {
  photos: SharePhoto[];
  text?: string;
  /** Fresh URLs for the same photos (matched by `id`); called at most once, when a download fails. */
  refresh?: () => Promise<SharePhoto[]>;
  onProgress?: (done: number, total: number) => void;
}

export type PhotoShareStatus =
  | 'shared'
  | 'downloaded'
  | 'cancelled'
  | 'offline'
  | 'failed'
  /** Web: the files are ready but the browser wants a new tap before it opens its share sheet (`resume`). */
  | 'needsTap'
  /** Web: the images cannot be read by the page; the user can open one (`openUrl`). */
  | 'blocked'
  | 'busy';

export interface PhotoShareResult {
  status: PhotoShareStatus;
  /** Photos that could not be downloaded (the others were still shared). */
  failed: number;
  resume?: () => Promise<PhotoShareResult>;
  openUrl?: string;
}

export const SHARE_CACHE_DIR = 'share-photos';
const CONCURRENCY = 3;

interface Item {
  photo: SharePhoto;
  index: number;
}

interface Downloaded<T> {
  /** In the order of the request. */
  files: T[];
  failed: Item[];
  errors: unknown[];
  refreshOffline: boolean;
}

/** Shares photos as real image files (never as links) through the OS share sheet. */
@Injectable({ providedIn: 'root' })
export class PhotoShareService {
  private readonly _platform = inject(PHOTO_SHARE_PLATFORM);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);

  /** A share is being prepared or its sheet is open. */
  readonly busy = signal(false);

  /** `share()` plus the toasts for every outcome the user has to know about. */
  async shareWithFeedback(request: PhotoShareRequest): Promise<PhotoShareResult> {
    const result = await this.share(request);
    await this._report(result);
    return result;
  }

  async share(request: PhotoShareRequest): Promise<PhotoShareResult> {
    if (this.busy() || !request.photos.length) return { status: 'busy', failed: 0 };
    if (!this._platform.isOnline()) return { status: 'offline', failed: 0 };
    this.busy.set(true);
    try {
      return this._platform.isNative() ? await this._shareNative(request) : await this._shareWeb(request);
    } catch {
      return { status: 'failed', failed: request.photos.length };
    } finally {
      this.busy.set(false);
    }
  }

  private async _shareNative(request: PhotoShareRequest): Promise<PhotoShareResult> {
    // The previous share's files are removed only now: the receiving app may still have been reading them.
    await this._platform.resetCacheDir(SHARE_CACHE_DIR);
    const done = await this._downloadAll(request, async ({ photo, index }) => {
      const path = `${SHARE_CACHE_DIR}/${fileName(photo, index, extensionOfUrl(photo.url))}`;
      await this._platform.downloadToCache(photo.url, path);
      return this._platform.cacheFileUri(path);
    });
    const failed = done.failed.length;
    if (!done.files.length) return { status: done.refreshOffline || !this._platform.isOnline() ? 'offline' : 'failed', failed };
    try {
      await this._platform.shareFiles(done.files, request.text);
    } catch (e) {
      const message = String((e as Error)?.message ?? '');
      if (/cancell?ed/i.test(message)) return { status: 'cancelled', failed };
      if (/in progress/i.test(message)) return { status: 'busy', failed };
      return { status: 'failed', failed };
    }
    return { status: 'shared', failed };
  }

  private async _shareWeb(request: PhotoShareRequest): Promise<PhotoShareResult> {
    const done = await this._downloadAll(request, async ({ photo, index }) => {
      const response = await this._platform.fetch(photo.url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const ext = EXTENSIONS[blob.type] ?? extensionOfUrl(photo.url);
      return new File([blob], fileName(photo, index, ext), { type: blob.type || MIME_TYPES[ext] });
    });
    const failed = done.failed.length;
    if (!done.files.length) {
      if (done.refreshOffline || !this._platform.isOnline()) return { status: 'offline', failed };
      // `fetch` throws a TypeError when CORS (or the network) stops it, unlike an HTTP error.
      if (done.errors.every(e => e instanceof TypeError)) {
        return { status: 'blocked', failed, openUrl: done.failed[0].photo.url };
      }
      return { status: 'failed', failed };
    }
    return this._webShareFiles(done.files, request.text, failed);
  }

  private async _webShareFiles(files: File[], text: string | undefined, failed: number): Promise<PhotoShareResult> {
    if (this._platform.canWebShare(files)) {
      try {
        await this._platform.webShare({ files, ...(text ? { text } : {}) });
        return { status: 'shared', failed };
      } catch (e) {
        const name = (e as Error)?.name;
        if (name === 'AbortError') return { status: 'cancelled', failed };
        // The download took longer than the browser's "recent user gesture" window.
        if (name === 'NotAllowedError') {
          return { status: 'needsTap', failed, resume: () => this._webShareFiles(files, text, failed) };
        }
      }
    }
    files.forEach(file => this._platform.saveFile(file));
    return { status: 'downloaded', failed };
  }

  /** Runs `load` for every photo, a few at a time; failures get one retry with refreshed URLs. */
  private async _downloadAll<T>(request: PhotoShareRequest, load: (item: Item) => Promise<T>): Promise<Downloaded<T>> {
    const total = request.photos.length;
    const results = new Array<T | undefined>(total);
    const errors = new Map<number, unknown>();
    let done = 0;
    request.onProgress?.(0, total);

    const run = async (items: Item[]) => {
      const queue = [...items];
      const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          try {
            results[item.index] = await load(item);
            errors.delete(item.index);
            request.onProgress?.(++done, total);
          } catch (e) {
            errors.set(item.index, e);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
    };

    let items: Item[] = request.photos.map((photo, index) => ({ photo, index }));
    await run(items);

    let refreshOffline = false;
    if (errors.size && request.refresh) {
      try {
        const fresh = new Map((await request.refresh()).map(p => [p.id, p.url]));
        items = items.map(i => ({ ...i, photo: { ...i.photo, url: fresh.get(i.photo.id) ?? i.photo.url } }));
        await run(items.filter(i => errors.has(i.index)));
      } catch (e) {
        // HttpClient reports "no connection" as status 0.
        refreshOffline = (e as { status?: number })?.status === 0;
      }
    }

    return {
      files: results.filter((r): r is Awaited<T> => r !== undefined) as T[],
      failed: items.filter(i => errors.has(i.index)),
      errors: [...errors.values()],
      refreshOffline,
    };
  }

  private async _report(result: PhotoShareResult): Promise<void> {
    const { status, failed, resume, openUrl } = result;
    const t = (key: string, params?: Record<string, unknown>) => this._transloco.translate(`shared.photoShare.${key}`, params);
    if (status === 'offline' || status === 'failed') return this._toast(t(status), 'danger');
    if (status === 'needsTap' && resume) {
      return this._toast(t('needsTap'), undefined, {
        text: t('shareNow'),
        handler: () => void resume().then(r => this._report(r)),
      });
    }
    if (status === 'blocked' && openUrl) {
      return this._toast(t('blocked'), 'danger', { text: t('open'), handler: () => this._platform.openInNewTab(openUrl) });
    }
    if (status === 'cancelled' || status === 'busy') return;
    if (failed) return this._toast(t('partial', { count: failed }), 'warning');
    if (status === 'downloaded') return this._toast(t('downloaded'));
  }

  private async _toast(message: string, color?: string, action?: { text: string; handler: () => void }): Promise<void> {
    const toast = await this._toastCtrl.create({
      message,
      color,
      duration: action ? 15_000 : 3500,
      position: 'top',
      buttons: action ? [action] : undefined,
    });
    await toast.present();
  }
}

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MIME_TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** The storage key keeps the extension of the uploaded file; a native download gives no content type. */
export function extensionOfUrl(url: string): string {
  const ext = /\.(jpe?g|png|webp)$/i.exec(url.split(/[?#]/)[0])?.[1].toLowerCase() ?? 'jpg';
  return ext === 'jpeg' ? 'jpg' : ext;
}

/** ASCII only (Android guesses the type from the name); the position keeps names unique. */
export function fileName(photo: SharePhoto, index: number, extension: string): string {
  const base = (photo.name ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'photo'}-${String(index + 1).padStart(2, '0')}.${extension}`;
}
