import { inject, Injectable } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { AUTH_TOKEN_PROVIDER } from '../auth-token-provider';
import { tokenUserId } from './offline-scope';
import { OutboxStore } from './outbox.store';

/**
 * What an explicit logout does with unsent items. Every logout button asks `confirmLogout()` first;
 * a session that ends on its own (401) does not, so its items stay for the next login.
 */
@Injectable({ providedIn: 'root' })
export class UnsentLogoutService {
  private readonly _outbox = inject(OutboxStore);
  private readonly _tokens = inject(AUTH_TOKEN_PROVIDER, { optional: true });
  private readonly _alertCtrl = inject(AlertController);
  private readonly _transloco = inject(TranslocoService);

  /** `false`: the user keeps the unsent items and stays signed in. */
  async confirmLogout(): Promise<boolean> {
    if (!this._outbox.enabled) return true;
    const userId = tokenUserId(this._tokens?.getToken());
    if (!userId) return true;
    await this._outbox.load();
    const count = this._outbox.items().filter(i => i.userId === userId).length;
    if (!count) return true;

    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('offline.logout.title'),
      message: this._transloco.translate('offline.logout.message', { count }),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        { text: this._transloco.translate('offline.logout.confirm'), role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') return false;
    await this._outbox.removeForUser(userId);
    return true;
  }

  /** The account is gone: its items go too. Call before the local session is cleared. */
  async discardForCurrentUser(): Promise<void> {
    const userId = tokenUserId(this._tokens?.getToken());
    if (this._outbox.enabled && userId) await this._outbox.removeForUser(userId);
  }
}
