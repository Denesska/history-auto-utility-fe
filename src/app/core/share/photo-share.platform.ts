import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

/** Everything `PhotoShareService` needs from the device / browser, behind a token so specs can replace it. */
export interface PhotoSharePlatform {
  isNative(): boolean;
  isOnline(): boolean;
  /** Removes `dir` (and what is in it) from the app cache and creates it empty. */
  resetCacheDir(dir: string): Promise<void>;
  /** Native download straight into the app cache (no CORS). Rejects on an HTTP error or without a network. */
  downloadToCache(url: string, path: string): Promise<void>;
  /** `file://` URI of a file in the app cache. */
  cacheFileUri(path: string): Promise<string>;
  shareFiles(uris: string[], text?: string): Promise<void>;
  fetch(url: string): Promise<Response>;
  canWebShare(files: File[]): boolean;
  webShare(data: ShareData): Promise<void>;
  saveFile(file: File): void;
  openInNewTab(url: string): void;
}

const TIMEOUT_MS = 20_000;

export const PHOTO_SHARE_PLATFORM = new InjectionToken<PhotoSharePlatform>('PHOTO_SHARE_PLATFORM', {
  providedIn: 'root',
  factory: (): PhotoSharePlatform => ({
    isNative: () => Capacitor.isNativePlatform(),
    isOnline: () => navigator.onLine,
    resetCacheDir: async dir => {
      // Missing on the first share.
      await Filesystem.rmdir({ path: dir, directory: Directory.Cache, recursive: true }).catch(() => undefined);
      // Android's downloadFile does not create parent folders.
      await Filesystem.mkdir({ path: dir, directory: Directory.Cache, recursive: true });
    },
    downloadToCache: async (url, path) => {
      await Filesystem.downloadFile({ url, path, directory: Directory.Cache, connectTimeout: TIMEOUT_MS, readTimeout: TIMEOUT_MS });
    },
    cacheFileUri: async path => (await Filesystem.getUri({ path, directory: Directory.Cache })).uri,
    shareFiles: async (files, text) => {
      await Share.share({ files, ...(text ? { text } : {}) });
    },
    // `no-store`: an <img> may have cached the same URL without CORS headers, which would fail the fetch.
    fetch: url => fetch(url, { cache: 'no-store' }),
    canWebShare: files => typeof navigator.share === 'function' && !!navigator.canShare?.({ files }),
    webShare: data => navigator.share(data),
    saveFile: file => {
      const href = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = href;
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    },
    openInNewTab: url => {
      window.open(url, '_blank', 'noopener');
    },
  }),
});
