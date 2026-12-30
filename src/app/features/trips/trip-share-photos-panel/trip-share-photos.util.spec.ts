import { MAX_SHARED_PHOTOS, initialSelection, toSharePhotos, toggleSelection } from './trip-share-photos.util';

describe('trip share photos selection', () => {
  const ids = Array.from({ length: 35 }, (_, i) => i + 1);

  it('selects everything up to the limit', () => {
    expect(initialSelection([1, 2])).toEqual([1, 2]);
    expect(initialSelection(ids).length).toBe(MAX_SHARED_PHOTOS);
  });

  it('toggles and never goes past the limit', () => {
    const full = initialSelection(ids);
    expect(toggleSelection(full, 31)).toEqual(full);
    const freed = toggleSelection(full, 1);
    expect(freed.length).toBe(MAX_SHARED_PHOTOS - 1);
    expect(toggleSelection(freed, 31)).toContain(31);
  });

  it('maps trip photos to the full-size URL', () => {
    const photo = { id: 3, url: 'full', thumb_url: 'thumb' } as any;
    expect(toSharePhotos([photo], 'Alps')).toEqual([{ id: 3, url: 'full', name: 'Alps' }]);
  });
});
