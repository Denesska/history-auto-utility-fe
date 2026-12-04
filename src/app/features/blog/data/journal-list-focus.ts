import { Injectable } from '@angular/core';

/**
 * Which tab the list should open on next: the one holding the entry that was just saved, so the
 * writer finds it there instead of on whatever tab happened to be selected.
 */
@Injectable({ providedIn: 'root' })
export class JournalListFocus {
  private _tab: string | null = null;

  /** `carId` of a vehicle entry, `null` for a personal one. */
  request(carId: number | null): void {
    this._tab = carId === null ? 'personal' : `car-${carId}`;
  }

  /** The requested tab key, once. */
  take(): string | null {
    const tab = this._tab;
    this._tab = null;
    return tab;
  }
}
