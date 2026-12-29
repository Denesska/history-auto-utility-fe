import { SharePhoto } from '@hau/core/share/photo-share.service';
import { TripPhoto } from '../trips.model';

/** Most photos one share may carry. */
export const MAX_SHARED_PHOTOS = 30;

export function toSharePhotos(photos: TripPhoto[], tripName: string): SharePhoto[] {
  return photos.map(p => ({ id: p.id, url: p.url, name: tripName }));
}

/** Everything selected, up to the limit. */
export function initialSelection(ids: number[], max = MAX_SHARED_PHOTOS): number[] {
  return ids.slice(0, max);
}

/** Adds or removes `id`; adding past the limit does nothing. */
export function toggleSelection(selected: number[], id: number, max = MAX_SHARED_PHOTOS): number[] {
  if (selected.includes(id)) return selected.filter(x => x !== id);
  return selected.length >= max ? selected : [...selected, id];
}
