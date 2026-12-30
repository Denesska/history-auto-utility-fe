import { inject, Injectable, signal } from '@angular/core';
import { AlertController, NavController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { JournalApiService } from './journal-api.service';

/** What a reader of someone else's shared story can do with it (list and article page). */
@Injectable({ providedIn: 'root' })
export class JournalReaderService {
  private readonly _alertCtrl = inject(AlertController);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _navCtrl = inject(NavController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _api = inject(JournalApiService);

  /** A copy is running: photos are copied on the server, so it can take a while. */
  readonly copying = signal(false);

  async confirmRemove(id: number, onRemoved: () => void): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('blog.reader.removeHeader'),
      message: this._transloco.translate('blog.reader.removeMessage'),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.remove'),
          role: 'destructive',
          handler: () => void this._run(() => firstValueFrom(this._api.hideEntry(id)), 'blog.reader.removed', onRemoved),
        },
      ],
    });
    await alert.present();
  }

  addBack(id: number, onAdded: () => void): void {
    void this._run(() => firstValueFrom(this._api.unhideEntry(id)), 'blog.reader.restored', onAdded);
  }

  /** Creates the caller's own draft and opens it in the editor. */
  async editCopy(id: number): Promise<void> {
    if (this.copying()) return;
    this.copying.set(true);
    try {
      const copy = await firstValueFrom(this._api.copyEntry(id));
      void this._navCtrl.navigateForward(`/main/blog/${copy.id}/edit`, { animated: false });
    } catch {
      await this._toast('blog.reader.failed', 'danger');
    } finally {
      this.copying.set(false);
    }
  }

  private async _run(request: () => Promise<unknown>, doneKey: string, done: () => void): Promise<void> {
    try {
      await request();
    } catch {
      await this._toast('blog.reader.failed', 'danger');
      return;
    }
    done();
    await this._toast(doneKey);
  }

  private async _toast(key: string, color?: string): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate(key),
      duration: 3000,
      color,
      position: 'top',
    });
    await toast.present();
  }
}
