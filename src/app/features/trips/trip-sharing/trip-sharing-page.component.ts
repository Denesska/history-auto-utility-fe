import { Component, DestroyRef, OnInit, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { NotificationsSocketService } from '@hau/core/notifications-socket.service';
import {
  SharePeoplePanelComponent,
  SharePerson,
} from '@hau/shared/component/share-people-panel/share-people-panel.component';
import { AlertController, NavController, ViewWillEnter, ViewWillLeave } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TripsService } from '../trips.service';
import { Trip, TripAccessDto } from '../trips.model';

/** Machine codes the invite endpoint answers with (400), mapped to `trips.share.errors.*`. */
const INVITE_ERROR_CODES = ['TRIP_SHARE_SELF', 'TRIP_SHARE_ALREADY_INVITED', 'TRIP_SHARE_ALREADY_HAS_ACCESS'];

/**
 * `/main/trips/:tripId/partajare` — who a trip is shared with. Same UI as car sharing
 * (`<app-share-people-panel>`) but without roles: everyone with access sees and edits the whole trip.
 * The creator / car owner can invite and remove; a person who was given access can only leave.
 */
@Component({
  selector: 'app-trip-sharing-page',
  template: `
    @if (trip(); as t) {
      <app-share-people-panel
        [subtitle]="'trips.share.subtitle' | transloco: { name: t.name }"
        [people]="people()"
        [loading]="loading()"
        [canManage]="!!t.can_share"
        [ownerLabel]="'trips.share.owner' | transloco"
        [canLeave]="!t.can_share && t.access === 'shared'"
        [leaveLabel]="'trips.share.leave.cta' | transloco"
        [inviting]="inviting()"
        [error]="error()"
        (invite)="invite($event.email)"
        (remove)="remove($event)"
        (leave)="confirmLeave()" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [SharePeoplePanelComponent, TranslocoPipe],
})
export class TripSharingPageComponent implements OnInit, ViewWillEnter, ViewWillLeave {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _route = inject(ActivatedRoute);
  private readonly _navCtrl = inject(NavController);
  private readonly _alertCtrl = inject(AlertController);
  private readonly _tripsService = inject(TripsService);
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _socket = inject(NotificationsSocketService);

  tripId = 0;
  readonly trip = signal<Trip | null>(null);
  readonly people = signal<SharePerson[]>([]);
  readonly loading = signal(true);
  readonly inviting = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    // Live-refresh "pending" -> accepted when the invitee accepts.
    this._socket.notification$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(notif => {
      if (
        notif.type === 'TRIP_SHARE_ACCEPTED' &&
        Number(notif.data['tripId']) === this.tripId
      ) {
        this._loadAccess();
      }
    });
  }

  // Ionic caches routed pages, so ngOnDestroy doesn't reliably fire on back-navigation — see header-actions.service.ts.
  ionViewWillEnter(): void {
    this.tripId = Number(this._route.snapshot.paramMap.get('tripId'));
    this._headerActions.setTitle(this._transloco.translate('trips.share.title'));
    this.loading.set(true);
    this.error.set(null);
    this._tripsService
      .getTrip(this.tripId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: t => {
          this.trip.set(t);
          this._loadAccess();
        },
        error: () => void this._navCtrl.navigateBack(HAU_ROUTES.cars.fullPath),
      });
  }

  ionViewWillLeave(): void {
    this._headerActions.clear();
    this._headerActions.clearTitle();
  }

  private _loadAccess(): void {
    this._tripsService
      .getAccess(this.tripId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: rows => {
          this.people.set(rows.map(r => this._toPerson(r)));
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  private _toPerson(r: TripAccessDto): SharePerson {
    return { id: `${r.is_owner ? 'o' : 'u'}${r.user.id}`, user: r.user, isOwner: r.is_owner, pending: r.pending };
  }

  invite(email: string): void {
    this.inviting.set(true);
    this.error.set(null);
    this._tripsService.inviteUser(this.tripId, email).subscribe({
      next: () => {
        this.inviting.set(false);
        this._loadAccess();
      },
      error: err => {
        const code = err?.error?.message;
        this.error.set(
          this._transloco.translate(
            INVITE_ERROR_CODES.includes(code)
              ? `trips.share.errors.${code}`
              : err?.status === 404
                ? 'trips.share.errors.notFound'
                : 'trips.share.errors.generic',
          ),
        );
        this.inviting.set(false);
      },
    });
  }

  remove(person: SharePerson): void {
    this._tripsService.removeAccess(this.tripId, person.user.id).subscribe({ next: () => this._loadAccess() });
  }

  async confirmLeave(): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('trips.share.leave.header'),
      message: this._transloco.translate('trips.share.leave.message', { name: this.trip()?.name ?? '' }),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('trips.share.leave.cta'),
          role: 'destructive',
          handler: () =>
            this._tripsService.leaveTrip(this.tripId).subscribe({
              next: () => void this._navCtrl.navigateRoot(HAU_ROUTES.cars.fullPath),
            }),
        },
      ],
    });
    await alert.present();
  }
}
