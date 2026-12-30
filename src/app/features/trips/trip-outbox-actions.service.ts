import { inject, Injectable } from '@angular/core';
import { ActionSheetController, AlertController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { refreshOutline, trashOutline } from 'ionicons/icons';
import { TranslocoService } from '@jsverse/transloco';
import { OutboxItem } from '@hau/core/offline/outbox.store';
import { DuplicateExpensePromptService, PossibleDuplicate } from '@hau/shared/services/duplicate-expense-prompt.service';
import { TripOutboxService } from './trip-outbox.service';

/** What the user can do with an unsent item: the same sheet on the trip page and on the trips list. */
@Injectable({ providedIn: 'root' })
export class TripOutboxActionsService {
  private readonly _outbox = inject(TripOutboxService);
  private readonly _sheetCtrl = inject(ActionSheetController);
  private readonly _alertCtrl = inject(AlertController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _duplicatePrompt = inject(DuplicateExpensePromptService);

  constructor() {
    addIcons({ refreshOutline, trashOutline });
  }

  /** Short text for the item: what it is. */
  title(item: OutboxItem): string {
    const p = item.payload as { description?: string; amount?: number; currency?: string; text?: string | null };
    if (item.kind === 'expense') return [p.description, `${p.amount} ${p.currency}`].filter(Boolean).join(' · ');
    return p.text?.trim() || this._transloco.translate('offline.outbox.memory');
  }

  /** Why it is still here. */
  reason(item: OutboxItem): string {
    return this._transloco.translate(`offline.outbox.reason.${this._reasonKey(item)}`);
  }

  /** Several items: pick one first. */
  async openList(items: OutboxItem[]): Promise<void> {
    if (items.length === 1) return this.open(items[0]);
    const sheet = await this._sheetCtrl.create({
      header: this._transloco.translate('offline.outbox.title'),
      buttons: [
        ...items.map(item => ({ text: this.title(item), data: item.clientId })),
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
      ],
    });
    await sheet.present();
    const { data } = await sheet.onDidDismiss();
    const picked = items.find(i => i.clientId === data);
    if (picked) await this.open(picked);
  }

  async open(item: OutboxItem): Promise<void> {
    const sheet = await this._sheetCtrl.create({
      header: this.title(item),
      subHeader: this.reason(item),
      buttons: [
        { text: this._transloco.translate('offline.outbox.tryNow'), icon: 'refresh-outline', role: 'retry' },
        { text: this._transloco.translate('common.delete'), icon: 'trash-outline', role: 'destructive' },
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
      ],
    });
    await sheet.present();
    const { role } = await sheet.onDidDismiss();
    if (role === 'retry') await this._retry(item);
    else if (role === 'destructive') await this._confirmDiscard(item);
  }

  private async _retry(item: OutboxItem): Promise<void> {
    if (!item.duplicate) return this._outbox.retry(item.clientId);
    const answer = await this._duplicatePrompt.ask(item.duplicate as PossibleDuplicate);
    if (answer) await this._outbox.retry(item.clientId, answer);
  }

  private async _confirmDiscard(item: OutboxItem): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('offline.outbox.deleteTitle'),
      message: this.title(item),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        { text: this._transloco.translate('common.delete'), role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role === 'destructive') await this._outbox.discard(item.clientId);
  }

  private _reasonKey(item: OutboxItem): string {
    if (item.state === 'pending') return 'waiting';
    if (item.duplicate) return 'duplicate';
    if (item.errorStatus === 404) return 'tripGone';
    if (item.errorCode === 'FEATURE_DISABLED' || item.errorCode === 'WRONG_CONTEXT') return 'unavailable';
    if (item.errorStatus === 400) return 'invalid';
    return 'generic';
  }
}
