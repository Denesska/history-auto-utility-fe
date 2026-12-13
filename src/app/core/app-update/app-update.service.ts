import { inject, Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { AppUpdate, AppUpdateAvailability } from '@capawesome/capacitor-app-update';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { DeviceContextService } from '../device/device-context.service';

/**
 * Apple ID (numeric, from the App Store URL `.../id123456789`) of the iOS app. The plugin's
 * `openAppStore()` requires it on iOS. While empty the iOS popup is skipped (a button that
 * cannot open the store would be worse than no popup).
 */
const IOS_APP_STORE_ID = '';

// TEMP (preview build only): always show the popup at startup, without asking the store. Remove before release.
const FORCE_PREVIEW = true;

const SNOOZE_KEY = 'hau.appUpdate.snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const MIN_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

/**
 * Native-only "a newer build is in the store" popup. Detection is store-based (Play / App Store),
 * so it only appears once the update can actually be installed. See core/app-update/FEATURE.md.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly device = inject(DeviceContextService);
  private readonly alertCtrl = inject(AlertController);
  private readonly transloco = inject(TranslocoService);

  private lastCheckAt = 0;
  private inFlight = false;

  /** Startup check: always queries the store (and starts the throttle window). */
  check(): Promise<void> {
    return this.run(true);
  }

  /** Resume check: queries the store at most once every 6 hours. */
  checkThrottled(): Promise<void> {
    return this.run(false);
  }

  private async run(force: boolean): Promise<void> {
    if (!this.device.isNative || this.inFlight) return;
    if (!force && Date.now() - this.lastCheckAt < MIN_CHECK_INTERVAL_MS) return;
    if (FORCE_PREVIEW) {
      if (force) await this.showPopup('preview');
      return;
    }
    if (this.device.platform === 'ios' && !IOS_APP_STORE_ID) return;

    this.inFlight = true;
    this.lastCheckAt = Date.now();
    try {
      const info = await AppUpdate.getAppUpdateInfo();
      if (info.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) return;

      const version =
        (this.device.platform === 'ios' ? info.availableVersionName : info.availableVersionCode) ?? 'unknown';
      if (this.isSnoozed(version)) return;

      await this.showPopup(version);
    } catch (err) {
      // Expected for sideloaded/pilot builds or an app not yet in the store: stay silent.
      console.debug('[app-update] check skipped', err);
    } finally {
      this.inFlight = false;
    }
  }

  private async showPopup(version: string): Promise<void> {
    const t = (key: string) => firstValueFrom(this.transloco.selectTranslate(key));
    const [header, message, later, update] = await Promise.all([
      t('appUpdate.title'),
      t('appUpdate.message'),
      t('appUpdate.later'),
      t('appUpdate.update'),
    ]);
    const alert = await this.alertCtrl.create({
      header,
      message,
      buttons: [
        { text: later, role: 'cancel', handler: () => this.snooze(version) },
        { text: update, handler: () => this.openStore() },
      ],
    });
    await alert.present();
    await alert.onDidDismiss();
  }

  private openStore(): void {
    const options = this.device.platform === 'ios' ? { appId: IOS_APP_STORE_ID } : undefined;
    void AppUpdate.openAppStore(options).catch(err => console.debug('[app-update] openAppStore failed', err));
  }

  private snooze(version: string): void {
    try {
      localStorage.setItem(SNOOZE_KEY, JSON.stringify({ version, until: Date.now() + SNOOZE_MS }));
    } catch {
      // Storage unavailable: the popup may reappear on the next check, which is acceptable.
    }
  }

  private isSnoozed(version: string): boolean {
    try {
      const raw = localStorage.getItem(SNOOZE_KEY);
      if (!raw) return false;
      const s = JSON.parse(raw) as { version?: string; until?: number };
      return s.version === version && typeof s.until === 'number' && Date.now() < s.until;
    } catch {
      return false;
    }
  }
}
