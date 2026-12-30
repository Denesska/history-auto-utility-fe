import { inject, Injectable } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Trip } from './trips.model';
import { TripsService } from './trips.service';

/** "Delete" for the one who may delete the trip for everyone, "remove for me" (with Undo) for the rest. */
@Injectable({ providedIn: 'root' })
export class TripRemovalService {
  private readonly _alertCtrl = inject(AlertController);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _tripsService = inject(TripsService);

  async confirm(trip: Pick<Trip, 'id' | 'name' | 'can_delete'>, onRemoved: () => void): Promise<void> {
    const remove = !trip.can_delete;
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate(remove ? 'trips.remove.header' : 'trips.delete.header'),
      message: this._transloco.translate(remove ? 'trips.remove.message' : 'trips.delete.message', { name: trip.name }),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate(remove ? 'trips.remove.confirm' : 'common.delete'),
          role: 'destructive',
          handler: () => (remove ? this._hide(trip.id, onRemoved) : this._delete(trip.id, onRemoved)),
        },
      ],
    });
    await alert.present();
  }

  private _delete(tripId: number, onRemoved: () => void): void {
    this._tripsService.deleteTrip(tripId).subscribe({ next: onRemoved, error: () => this._failed() });
  }

  private _hide(tripId: number, onRemoved: () => void): void {
    this._tripsService.hideTrip(tripId).subscribe({
      next: async ({ hidden }) => {
        onRemoved();
        // Leaving a share cannot be undone, so Undo is offered only when something was merely hidden.
        const toast = await this._toastCtrl.create({
          message: this._transloco.translate('trips.remove.done'),
          duration: 6000,
          position: 'top',
          buttons: hidden
            ? [{ text: this._transloco.translate('trips.remove.undo'), handler: () => this._undo(tripId) }]
            : [],
        });
        await toast.present();
      },
      error: () => this._failed(),
    });
  }

  private _undo(tripId: number): void {
    this._tripsService.unhideTrip(tripId).subscribe({ error: () => this._failed() });
  }

  private async _failed(): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('trips.remove.failed'),
      duration: 4000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }
}
