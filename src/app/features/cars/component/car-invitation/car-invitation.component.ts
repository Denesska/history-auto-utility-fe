import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { CarInvitation } from '@hau/features/cars/service/car-invitation-api.service';
import { CarAccessFacade } from '@hau/features/cars/state/car-access/car-access.facade';
import { VehicleSilhouetteComponent } from '@hau/shared/component/vehicle-silhouette/vehicle-silhouette.component';
import { ImageFallbackDirective } from '@hau/shared/directive/image-fallback.directive';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { NotificationsFacade } from '@hau/shared/state/notifications/notifications.facade';
import { IonSpinner, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { Observable, take } from 'rxjs';

/** Accept/refuse layer over a car the user was invited to but has no access to yet. */
@Component({
  selector: 'app-car-invitation',
  templateUrl: './car-invitation.component.html',
  styleUrl: './car-invitation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ImageFallbackDirective, ImageUrlPipe, IonSpinner, TranslocoPipe, VehicleSilhouetteComponent],
})
export class CarInvitationComponent {
  readonly invitation = input.required<CarInvitation>();
  readonly accepted = output<void>();
  readonly refused = output<void>();

  readonly pending = signal<'accept' | 'refuse' | null>(null);

  private readonly _carAccessFacade = inject(CarAccessFacade);
  private readonly _notificationsFacade = inject(NotificationsFacade);
  private readonly _navHistory = inject(NavigationHistoryService);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);

  roleKey(): string {
    return this.invitation().role.toLowerCase();
  }

  accept(): void {
    this._run('accept', this._carAccessFacade.acceptInvitation(this.invitation().car_id), () => {
      this.accepted.emit();
    });
  }

  refuse(): void {
    this._run('refuse', this._carAccessFacade.leaveAccess(this.invitation().car_id), () => {
      void this._toast('cars.invitation.refused', 'success');
      this.refused.emit();
      // In place of this page, so Back doesn't return to the refused invite.
      this._navHistory.replaceCurrent(HAU_ROUTES.cars.fullPath);
    });
  }

  private _run(action: 'accept' | 'refuse', request$: Observable<void>, done: () => void): void {
    if (this.pending()) return;
    this.pending.set(action);
    request$.pipe(take(1)).subscribe({
      next: () => {
        this.pending.set(null);
        this._notificationsFacade.load();
        done();
      },
      error: err => {
        console.error(`Could not ${action} the car invitation:`, err);
        this.pending.set(null);
        void this._toast(`cars.invitation.${action}Error`, 'danger');
      },
    });
  }

  private async _toast(key: string, color: 'success' | 'danger'): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate(key),
      duration: color === 'success' ? 2500 : 4000,
      color,
      position: 'top',
    });
    await toast.present();
  }
}
