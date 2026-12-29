import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { IonIcon, NavController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { shareOutline } from 'ionicons/icons';
import { TranslocoPipe } from '@jsverse/transloco';
import { catchError, filter, merge, of, startWith, switchMap } from 'rxjs';
import { NotificationsSocketService } from '@hau/core/notifications-socket.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { ActionListRowComponent } from '@hau/shared/component/action-list-row/action-list-row.component';
import { SharedTripDto } from '../trips.model';
import { TripsService } from '../trips.service';
import { tripRootPath } from '../trips.routes.const';
import { formatTripDateRange } from '../trips.util';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

/**
 * "Trips shared with me" block of the garage (personal context only): invites waiting for an answer
 * (Accept / Decline) and accepted shared trips (tap to open). Renders nothing when there are none.
 * Mirrors the "Shared with me" cars block next to it (see `cars-list.component.html`).
 */
@Component({
  selector: 'app-shared-trips-section',
  templateUrl: './shared-trips-section.component.html',
  styleUrl: './shared-trips-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, ActionListRowComponent, TranslocoPipe],
})
export class SharedTripsSectionComponent implements OnInit {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _tripsService = inject(TripsService);
  private readonly _offline = inject(OfflineStore);
  private readonly _navCtrl = inject(NavController);
  private readonly _session = inject(SessionContextService);
  private readonly _socket = inject(NotificationsSocketService);

  readonly trips = signal<SharedTripDto[]>([]);
  /** Trip id whose Accept/Decline request is in flight. */
  readonly busyId = signal<number | null>(null);

  constructor() {
    addIcons({ shareOutline });
  }

  ngOnInit(): void {
    if (!this._session.isPersonal()) return;
    merge(
      this._tripsService.tripsChanged$,
      this._offline.reload$,
      this._socket.notification$.pipe(
        filter(n => n.type === 'TRIP_SHARED' || n.type === 'TRIP_SHARE_REMOVED'),
      ),
    )
      .pipe(
        startWith(null),
        // Caught inside, so one failed load doesn't stop later reloads.
        switchMap(() => this._tripsService.getSharedTrips().pipe(catchError(() => of([])))),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe(list => this.trips.set(list));
  }

  /** Person who shared it, then the car. */
  subtitle(t: SharedTripDto): string {
    const name = `${t.creator.first_name ?? ''} ${t.creator.last_name ?? ''}`.trim() || t.creator.email;
    return [name, t.car_label].filter(Boolean).join(' · ');
  }

  dateRange(t: SharedTripDto): string {
    return formatTripDateRange(t);
  }

  open(t: SharedTripDto): void {
    if (!t.pending) void this._navCtrl.navigateForward(tripRootPath(t.id));
  }

  accept(t: SharedTripDto): void {
    this.busyId.set(t.id);
    this._tripsService.acceptShare(t.id).subscribe({ error: () => this.busyId.set(null), complete: () => this.busyId.set(null) });
  }

  decline(t: SharedTripDto): void {
    this.busyId.set(t.id);
    this._tripsService.declineShare(t.id).subscribe({ error: () => this.busyId.set(null), complete: () => this.busyId.set(null) });
  }
}
