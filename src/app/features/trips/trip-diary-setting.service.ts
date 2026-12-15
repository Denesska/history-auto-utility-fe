import { inject, Injectable, signal } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { SettingsService } from '../settings/settings.service';

/**
 * The user's "Trip diary & stories" switch (user setting `trip_diary_enabled`, default on).
 * Off = Trips behaves as a pure expense tracker (no memories / ratings / photos / story layer).
 * `enabled` stays `true` until the setting has loaded, so the diary UI never flashes away on a slow load.
 */
@Injectable({ providedIn: 'root' })
export class TripDiarySettingService {
  private readonly _settings = inject(SettingsService);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);

  private readonly _enabled = signal(true);
  readonly enabled = this._enabled.asReadonly();

  constructor() {
    this._settings.getSettings().subscribe({
      next: s => this._enabled.set(s.trip_diary_enabled ?? true),
      error: () => {},
    });
  }

  /** Optimistic: flips immediately, persists, and reverts with an error toast on failure. */
  async setEnabled(value: boolean): Promise<void> {
    const previous = this._enabled();
    if (value === previous) return;
    this._enabled.set(value);
    try {
      await firstValueFrom(this._settings.updateSettings({ trip_diary_enabled: value }));
    } catch {
      this._enabled.set(previous);
      const toast = await this._toastCtrl.create({
        message: this._transloco.translate('settings.saveError'),
        duration: 4000,
        color: 'danger',
        position: 'top',
      });
      await toast.present();
    }
  }
}
