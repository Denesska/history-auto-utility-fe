import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Actions, ofActionDispatched } from '@ngxs/store';
import { catchError, EMPTY, filter, fromEvent, map, merge, of, Subject, switchMap } from 'rxjs';
import { FeatureService } from '@hau/core/features/feature.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { SessionReset } from '@hau/core/session/session.actions';
import { pickOngoingTrip } from './ongoing-trip.util';
import { Trip } from './trips.model';
import { TripsService } from './trips.service';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

/**
 * The trip currently under way (see `pickOngoingTrip`), or null. Fetched only in a personal session with
 * the `trips` feature on; refetched when a trip changes, the session context changes and the app returns
 * to the foreground. Cleared at once on `SessionReset`, so nothing leaks between accounts.
 */
@Injectable({ providedIn: 'root' })
export class OngoingTripService {
  private readonly _tripsService = inject(TripsService);
  private readonly _sessionContext = inject(SessionContextService);
  private readonly _features = inject(FeatureService);

  private readonly _ongoing = signal<Trip | null>(null);
  readonly ongoing = this._ongoing.asReadonly();

  /** true = (re)fetch, false = clear. Either one cancels a request still in flight. */
  private readonly _fetch$ = new Subject<boolean>();

  constructor() {
    this._fetch$
      .pipe(
        switchMap(fetch =>
          fetch
            ? this._tripsService.getAllTrips().pipe(
                map(pickOngoingTrip),
                catchError(() => EMPTY), // keep the last value
              )
            : of(null),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(trip => this._ongoing.set(trip));

    inject(Actions)
      .pipe(ofActionDispatched(SessionReset), takeUntilDestroyed())
      .subscribe(() => this._fetch$.next(false));

    merge(
      this._tripsService.tripsChanged$,
      inject(OfflineStore).reload$,
      fromEvent(document, 'visibilitychange').pipe(filter(() => document.visibilityState === 'visible')),
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => this._fetch$.next(this._allowed()));

    effect(() => {
      this._sessionContext.context(); // refetch on every new context, not only when `_allowed` flips
      const allowed = this._allowed();
      untracked(() => this._fetch$.next(allowed));
    });
  }

  private _allowed(): boolean {
    return this._sessionContext.isPersonal() && this._features.loaded() && this._features.isEnabled('trips');
  }
}
