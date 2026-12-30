import { HttpClient } from '@angular/common/http';
import { DestroyRef, inject, Injectable, InjectionToken } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { AppUpdate, AppUpdateAvailability } from '@capawesome/capacitor-app-update';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DeviceContextService } from '../device/device-context.service';
import { BLOCKING_OVERLAY_CLASS } from '../navigation/overlay-back.service';
import { ClientInfo, loadClientInfo } from './client-info';

/**
 * Apple ID (numeric, from the App Store URL `.../id123456789`) of the iOS app. The plugin's
 * `openAppStore()` requires it on iOS. While empty no iOS popup is shown (a button that
 * cannot open the store would be worse than no popup); the check itself still runs.
 */
const IOS_APP_STORE_ID = '';
const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=ro.denhau.hau';

const SNOOZE_KEY = 'hau.appUpdate.snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const RESUME_INTERVAL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
/** Above Ionic's overlays (100): Android Back must not get past a required update. */
const BLOCK_BACK_PRIORITY = 101;

/** The installed client version (native or web), replaceable in unit tests. */
export const APP_UPDATE_CLIENT_INFO = new InjectionToken<() => Promise<ClientInfo>>('APP_UPDATE_CLIENT_INFO', {
  providedIn: 'root',
  factory: () => loadClientInfo,
});

/** The native store plugin, behind a token so tests can replace it. */
export const APP_UPDATE_PLUGIN = new InjectionToken<Pick<typeof AppUpdate, 'getAppUpdateInfo' | 'openAppStore'>>(
  'APP_UPDATE_PLUGIN',
  { providedIn: 'root', factory: () => AppUpdate },
);

interface StoreAnswer {
  answer: 'available' | 'none' | 'error' | 'skipped';
  build?: string;
  error?: string;
}

/** Response of `POST /version/check`. */
export interface ServerAnswer {
  status: 'up-to-date' | 'available' | 'required';
  latestVersion: string | null;
  latestBuild: number | null;
  remindAt: string | null;
}

/** What "Later" remembers: which releases were postponed, when and until when. */
interface Snooze {
  server?: string;
  store?: string;
  at?: number;
  until: number;
}

/**
 * Native-only "update the app" screen: optional (can be postponed) or required (blocks). Asks the
 * backend (published / minimum version) and the store. See core/app-update/FEATURE.md.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private readonly device = inject(DeviceContextService);
  private readonly alertCtrl = inject(AlertController);
  private readonly transloco = inject(TranslocoService);
  private readonly http = inject(HttpClient);
  private readonly store = inject(APP_UPDATE_PLUGIN);
  private readonly clientInfo = inject(APP_UPDATE_CLIENT_INFO);

  private lastAnswerAt = 0;
  private running: Promise<void> | null = null;
  private rerunForced = false;
  private alert: { element: HTMLIonAlertElement; required: boolean } | null = null;

  constructor() {
    const onBack = (event: Event) => {
      if (!this.alert?.required) return;
      (event as CustomEvent<{ register: (priority: number, handler: () => void) => void }>).detail.register(
        BLOCK_BACK_PRIORITY,
        () => undefined,
      );
    };
    document.addEventListener('ionBackButton', onBack);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('ionBackButton', onBack));
  }

  /** Cold start. */
  check(): Promise<void> {
    return this.run(false);
  }

  /** Resume: skipped if the backend answered less than 15 minutes ago. */
  checkThrottled(): Promise<void> {
    if (Date.now() - this.lastAnswerAt < RESUME_INTERVAL_MS) return Promise.resolve();
    return this.run(false);
  }

  /** An update reminder push was received or tapped: ask now and show it even if postponed. */
  checkAfterReminder(): Promise<void> {
    return this.run(true);
  }

  private run(ignoreSnooze: boolean): Promise<void> {
    if (!this.device.isNative) return Promise.resolve();
    if (this.running) {
      this.rerunForced ||= ignoreSnooze;
      return this.running;
    }
    this.running = this.evaluate(ignoreSnooze)
      // The check must never get in the way of the app.
      .catch(err => console.warn('[app-update] check failed', err))
      .then(() => {
        this.running = null;
        if (!this.rerunForced) return undefined;
        this.rerunForced = false;
        return this.run(true);
      });
    return this.running;
  }

  private async evaluate(ignoreSnooze: boolean): Promise<void> {
    const app = await this.clientInfo();
    const store = await this.askStore();
    const server = await this.askServer(app, store);
    if (server) this.lastAnswerAt = Date.now();

    if (this.device.platform === 'ios' && !IOS_APP_STORE_ID) return;

    if (server?.status === 'required') {
      if (!this.alert?.required) await this.show(true, server, store);
      return;
    }
    // A required screen is only lifted by a real answer, not by losing the connection.
    if (this.alert?.required && !server) return;

    if (server?.status !== 'available' && store.answer !== 'available') {
      if (server) await this.close();
      return;
    }
    if (this.alert && !this.alert.required) return;
    if (!ignoreSnooze && this.isSnoozed(server, store)) {
      await this.close();
      return;
    }
    await this.show(false, server, store);
  }

  private async askStore(): Promise<StoreAnswer> {
    if (this.device.platform === 'ios' && !IOS_APP_STORE_ID) return { answer: 'skipped' };
    try {
      const info = await this.withTimeout(this.store.getAppUpdateInfo());
      if (info.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) return { answer: 'none' };
      const build = this.device.platform === 'ios' ? info.availableVersionName : info.availableVersionCode;
      return { answer: 'available', build: build ?? 'unknown' };
    } catch (err) {
      // Sideloaded/pilot builds, no Play services, app not in the store: the backend still answers.
      return { answer: 'error', error: String((err as Error)?.message ?? err).slice(0, 200) };
    }
  }

  private async askServer(app: ClientInfo, store: StoreAnswer): Promise<ServerAnswer | null> {
    try {
      return await firstValueFrom(
        this.http
          .post<ServerAnswer>(`${environment.apiUrl}/version/check`, {
            platform: this.device.platform,
            version: app.version,
            ...(app.build ? { build: app.build } : {}),
            store: store.answer,
            ...(store.error ? { storeError: store.error } : {}),
          })
          .pipe(timeout(REQUEST_TIMEOUT_MS)),
      );
    } catch (err) {
      console.warn('[app-update] server check failed', err);
      return null;
    }
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('store query timed out')), REQUEST_TIMEOUT_MS);
      promise.then(resolve, reject).finally(() => clearTimeout(timer));
    });
  }

  private async show(required: boolean, server: ServerAnswer | null, store: StoreAnswer): Promise<void> {
    await this.close();
    const t = (key: string) => firstValueFrom(this.transloco.selectTranslate<string>(key));
    const [header, message, later, update] = await Promise.all([
      t(required ? 'appUpdate.requiredTitle' : 'appUpdate.title'),
      t(required ? 'appUpdate.requiredMessage' : 'appUpdate.message'),
      t('appUpdate.later'),
      t('appUpdate.update'),
    ]);
    // Returning false keeps a required screen open after the store was launched.
    const updateButton = { text: update, handler: () => (this.openStore(), !required) };
    const element = await this.alertCtrl.create({
      header,
      message,
      backdropDismiss: !required,
      ...(required ? { cssClass: BLOCKING_OVERLAY_CLASS } : {}),
      buttons: required
        ? [updateButton]
        : [{ text: later, role: 'cancel', handler: () => this.snooze(server, store) }, updateButton],
    });
    const shown = { element, required };
    this.alert = shown;
    void element.onDidDismiss().then(() => {
      if (this.alert === shown) this.alert = null;
    });
    await element.present();
  }

  private async close(): Promise<void> {
    const open = this.alert;
    if (!open) return;
    this.alert = null;
    await open.element.dismiss();
  }

  private openStore(): void {
    const options = this.device.platform === 'ios' ? { appId: IOS_APP_STORE_ID } : undefined;
    void this.store.openAppStore(options).catch(err => {
      console.warn('[app-update] openAppStore failed', err);
      if (this.device.platform === 'android') window.open(PLAY_STORE_URL, '_system');
    });
  }

  private snooze(server: ServerAnswer | null, store: StoreAnswer): void {
    const snooze: Snooze = {
      server: releaseKey(server),
      store: store.build,
      at: Date.now(),
      until: Date.now() + SNOOZE_MS,
    };
    try {
      localStorage.setItem(SNOOZE_KEY, JSON.stringify(snooze));
    } catch {
      // Storage unavailable: the popup may reappear on the next check, which is acceptable.
    }
  }

  /** Postponed, unless a newer release appeared or an admin asked again since. */
  private isSnoozed(server: ServerAnswer | null, store: StoreAnswer): boolean {
    let snooze: Snooze | null = null;
    try {
      snooze = JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? 'null') as Snooze | null;
    } catch {
      return false;
    }
    if (!snooze || typeof snooze.until !== 'number' || Date.now() >= snooze.until) return false;
    const newer = (now?: string, then?: string) => !!now && !!then && now !== then;
    if (newer(releaseKey(server), snooze.server) || newer(store.build, snooze.store)) return false;
    return !(server?.remindAt && Date.parse(server.remindAt) > (snooze.at ?? 0));
  }
}

function releaseKey(server: ServerAnswer | null): string | undefined {
  return server?.status === 'available' ? `${server.latestVersion}+${server.latestBuild ?? ''}` : undefined;
}
