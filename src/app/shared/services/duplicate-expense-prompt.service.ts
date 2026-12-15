import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { intlLocale } from '@hau/shared/utils/locale.util';

export interface DuplicateCandidate {
  kind: 'trip_expense' | 'maintenance_record';
  id: number;
  by_user_name: string;
  date: string;
  amount: number;
  currency: string;
  category_or_type: string;
  description: string | null;
  location_name: string | null;
}

/** Body of the 409 `POSSIBLE_DUPLICATE` the backend answers a create with. */
export interface PossibleDuplicate {
  same_user: boolean;
  candidate: DuplicateCandidate;
}

/** Extra create-body fields that resend the same create with the user's answer. */
export interface DuplicateResolutionFields {
  duplicate_resolution: 'merge' | 'separate';
  merge_into?: { kind: DuplicateCandidate['kind']; id: number };
}

/** Present on a create response that was merged into an existing entry. */
export interface MergedWith {
  by_user_name: string;
  source: 'istoric' | 'trip';
}

/**
 * "Possible duplicate" handling shared by the trip expense panel and the Istoric add panel:
 * detects the 409, asks the user, and shows the "merged" toast.
 */
@Injectable({ providedIn: 'root' })
export class DuplicateExpensePromptService {
  private readonly _alertCtrl = inject(AlertController);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);

  /** The duplicate info when `err` is the backend's POSSIBLE_DUPLICATE 409, else null. */
  parse(err: unknown): PossibleDuplicate | null {
    if (!(err instanceof HttpErrorResponse) || err.status !== 409) return null;
    const body = err.error as { code?: string; same_user?: boolean; candidate?: DuplicateCandidate } | null;
    if (body?.code !== 'POSSIBLE_DUPLICATE' || !body.candidate) return null;
    return { same_user: !!body.same_user, candidate: body.candidate };
  }

  /** Asks the user; resolves to the fields to resend with, or null when they cancelled. */
  async ask(dup: PossibleDuplicate): Promise<DuplicateResolutionFields | null> {
    const c = dup.candidate;
    const params = {
      name: c.by_user_name,
      amount: c.amount.toLocaleString(intlLocale(), { maximumFractionDigits: 2 }),
      currency: c.currency,
      date: this._formatDate(c.date),
      description: c.description?.trim() ? ` – ${c.description.trim()}` : '',
      location: c.location_name?.trim() ? ` ${this._transloco.translate('shared.duplicateExpense.at')} ${c.location_name.trim()}` : '',
    };
    const key = dup.same_user ? 'shared.duplicateExpense.same' : 'shared.duplicateExpense.other';
    const t = (k: string, p?: object): string => this._transloco.translate(`${key}.${k}`, p);

    return new Promise<DuplicateResolutionFields | null>(async resolve => {
      const separate: DuplicateResolutionFields = { duplicate_resolution: 'separate' };
      const alert = await this._alertCtrl.create({
        header: t('title'),
        message: t('message', params),
        backdropDismiss: false,
        buttons: [
          { text: this._transloco.translate('shared.duplicateExpense.cancel'), role: 'cancel', handler: () => resolve(null) },
          { text: t('separate'), handler: () => resolve(separate) },
          ...(dup.same_user
            ? []
            : [
                {
                  text: t('merge'),
                  handler: () => resolve({ duplicate_resolution: 'merge', merge_into: { kind: c.kind, id: c.id } } as DuplicateResolutionFields),
                },
              ]),
        ],
      });
      await alert.present();
    });
  }

  /** "Already existed - information merged" toast (Ionic toast: shown after the panel has closed). */
  async showMerged(merged: MergedWith | null | undefined): Promise<void> {
    if (!merged) return;
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('shared.duplicateExpense.merged', { name: merged.by_user_name }),
      duration: 3500,
      color: 'success',
      position: 'top',
    });
    await toast.present();
  }

  private _formatDate(iso: string): string {
    const d = new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', year: 'numeric' });
  }
}
