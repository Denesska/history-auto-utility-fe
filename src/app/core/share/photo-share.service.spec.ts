import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { PHOTO_SHARE_PLATFORM, PhotoSharePlatform } from './photo-share.platform';
import { PhotoShareService, SHARE_CACHE_DIR, SharePhoto, extensionOfUrl, fileName } from './photo-share.service';

describe('PhotoShareService', () => {
  let platform: jasmine.SpyObj<PhotoSharePlatform>;
  let toasts: any[];
  let service: PhotoShareService;

  const photos = (n: number, host = 'https://r2/old'): SharePhoto[] =>
    Array.from({ length: n }, (_, i) => ({ id: i + 1, url: `${host}/${i + 1}.jpg?sig=a`, name: 'Trip' }));
  const jpeg = () => new Response(new Blob(['x'], { type: 'image/jpeg' }));
  const named = (name: string) => Object.assign(new Error(name), { name });

  beforeEach(() => {
    platform = jasmine.createSpyObj<PhotoSharePlatform>('platform', [
      'isNative', 'isOnline', 'resetCacheDir', 'downloadToCache', 'cacheFileUri', 'shareFiles',
      'fetch', 'canWebShare', 'webShare', 'saveFile', 'openInNewTab',
    ]);
    platform.isNative.and.returnValue(true);
    platform.isOnline.and.returnValue(true);
    platform.resetCacheDir.and.resolveTo();
    platform.downloadToCache.and.resolveTo();
    platform.cacheFileUri.and.callFake(async path => `file:///cache/${path}`);
    platform.shareFiles.and.resolveTo();
    platform.fetch.and.callFake(async () => jpeg());
    platform.canWebShare.and.returnValue(true);
    platform.webShare.and.resolveTo();
    toasts = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: PHOTO_SHARE_PLATFORM, useValue: platform },
        { provide: ToastController, useValue: { create: async (o: any) => (toasts.push(o), { present: async () => undefined }) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
      ],
    });
    service = TestBed.inject(PhotoShareService);
  });

  it('shares the downloaded files natively, in order, never the links', async () => {
    const progress: number[] = [];
    const result = await service.share({ photos: photos(5), text: 'hi', onProgress: done => progress.push(done) });

    expect(result).toEqual({ status: 'shared', failed: 0 });
    expect(platform.resetCacheDir).toHaveBeenCalledOnceWith(SHARE_CACHE_DIR);
    expect(platform.shareFiles).toHaveBeenCalledOnceWith(
      [1, 2, 3, 4, 5].map(i => `file:///cache/${SHARE_CACHE_DIR}/Trip-0${i}.jpg`),
      'hi',
    );
    expect(progress).toEqual([0, 1, 2, 3, 4, 5]);
    expect(service.busy()).toBeFalse();
  });

  it('downloads at most 3 at a time', async () => {
    let running = 0;
    let max = 0;
    platform.downloadToCache.and.callFake(async () => {
      max = Math.max(max, ++running);
      await new Promise(resolve => setTimeout(resolve));
      running--;
    });
    await service.share({ photos: photos(8) });
    expect(max).toBe(3);
  });

  it('shares what it could download and says how many failed', async () => {
    platform.downloadToCache.and.callFake(async url => {
      if (url.includes('/2.jpg')) throw new Error('Error downloading file');
    });
    const result = await service.shareWithFeedback({ photos: photos(3) });

    expect(result).toEqual({ status: 'shared', failed: 1 });
    expect(platform.shareFiles.calls.mostRecent().args[0].length).toBe(2);
    expect(toasts.map(t => t.message)).toEqual(['shared.photoShare.partial']);
  });

  it('retries once with fresh URLs after an expired one', async () => {
    platform.downloadToCache.and.callFake(async url => {
      if (url.includes('/old/')) throw new Error('403');
    });
    const refresh = jasmine.createSpy('refresh').and.resolveTo(photos(2, 'https://r2/new'));
    const result = await service.share({ photos: photos(2), refresh });

    expect(result).toEqual({ status: 'shared', failed: 0 });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(platform.downloadToCache.calls.count()).toBe(4);
  });

  it('gives up after one refresh', async () => {
    platform.downloadToCache.and.rejectWith(new Error('403'));
    const refresh = jasmine.createSpy('refresh').and.resolveTo(photos(1));
    const result = await service.share({ photos: photos(1), refresh });

    expect(result.status).toBe('failed');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(platform.downloadToCache.calls.count()).toBe(2);
    expect(platform.shareFiles).not.toHaveBeenCalled();
  });

  it('treats a cancel as nothing to report', async () => {
    platform.shareFiles.and.rejectWith(new Error('Share canceled'));
    const result = await service.shareWithFeedback({ photos: photos(1) });

    expect(result.status).toBe('cancelled');
    expect(toasts).toEqual([]);
  });

  it('says it is offline without downloading anything', async () => {
    platform.isOnline.and.returnValue(false);
    const result = await service.shareWithFeedback({ photos: photos(1) });

    expect(result.status).toBe('offline');
    expect(platform.downloadToCache).not.toHaveBeenCalled();
    expect(toasts[0].message).toBe('shared.photoShare.offline');
  });

  it('ignores a second press while one is running', async () => {
    const first = service.share({ photos: photos(1) });
    expect((await service.share({ photos: photos(1) })).status).toBe('busy');
    await first;
    expect(platform.shareFiles).toHaveBeenCalledTimes(1);
  });

  describe('on the web', () => {
    beforeEach(() => platform.isNative.and.returnValue(false));

    it('shares files through navigator.share', async () => {
      const result = await service.share({ photos: photos(2) });

      expect(result.status).toBe('shared');
      const files = platform.webShare.calls.mostRecent().args[0].files!;
      expect(files.map(f => f.name)).toEqual(['Trip-01.jpg', 'Trip-02.jpg']);
      expect(platform.saveFile).not.toHaveBeenCalled();
    });

    it('downloads when files cannot be shared', async () => {
      platform.canWebShare.and.returnValue(false);
      const result = await service.share({ photos: photos(2) });

      expect(result.status).toBe('downloaded');
      expect(platform.saveFile).toHaveBeenCalledTimes(2);
    });

    it('asks for a new tap when the gesture was lost, then shares without downloading again', async () => {
      platform.webShare.and.rejectWith(named('NotAllowedError'));
      await service.shareWithFeedback({ photos: photos(1) });
      expect(toasts[0].buttons[0].text).toBe('shared.photoShare.shareNow');

      platform.webShare.and.resolveTo();
      toasts[0].buttons[0].handler();
      await new Promise(resolve => setTimeout(resolve));
      expect(platform.webShare).toHaveBeenCalledTimes(2);
      expect(platform.fetch).toHaveBeenCalledTimes(1);
    });

    it('treats a cancel as nothing to report', async () => {
      platform.webShare.and.rejectWith(named('AbortError'));
      expect((await service.share({ photos: photos(1) })).status).toBe('cancelled');
      expect(platform.saveFile).not.toHaveBeenCalled();
    });

    it('offers to open the photo when the fetch is blocked', async () => {
      platform.fetch.and.rejectWith(new TypeError('Failed to fetch'));
      const result = await service.shareWithFeedback({ photos: photos(1) });

      expect(result.status).toBe('blocked');
      expect(platform.openInNewTab).not.toHaveBeenCalled();
      toasts[0].buttons[0].handler();
      expect(platform.openInNewTab).toHaveBeenCalledOnceWith(photos(1)[0].url);
    });

    it('retries an expired URL', async () => {
      platform.fetch.and.callFake(async url => (url.includes('/old/') ? new Response(null, { status: 403 }) : jpeg()));
      const result = await service.share({ photos: photos(1), refresh: async () => photos(1, 'https://r2/new') });

      expect(result).toEqual({ status: 'shared', failed: 0 });
    });
  });

  it('names files in ASCII with the extension of the URL', () => {
    expect(extensionOfUrl('https://r2/a/b.JPEG?X-Amz=1.png')).toBe('jpg');
    expect(extensionOfUrl('https://r2/a/b.png')).toBe('png');
    expect(extensionOfUrl('https://r2/a/b')).toBe('jpg');
    expect(fileName({ url: '', name: 'Munții Făgăraș!' }, 0, 'jpg')).toBe('Muntii-Fagaras-01.jpg');
    expect(fileName({ url: '', name: 'Алтай' }, 11, 'png')).toBe('photo-12.png');
  });
});
