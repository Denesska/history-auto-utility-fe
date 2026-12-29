import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  NavController,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, addOutline, alertCircleOutline, carOutline, mapOutline, speedometerOutline, walletOutline } from 'ionicons/icons';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { FabActionService } from '@hau/core/fab-action.service';
import { DeviceContextService } from '@hau/core/device/device-context.service';
import { NavigationPreferencesService } from '@hau/core/navigation/navigation-preferences.service';
import { pickAddCarId } from '@hau/core/navigation/nav-takeover';
import { SingleCarService } from '@hau/core/navigation/single-car.service';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { ActionListRowComponent, ListRowAction } from '@hau/shared/component/action-list-row/action-list-row.component';
import { CarDto } from '@hau/autogenapi/models';
import { Observable } from 'rxjs';
import { TripFormComponent } from '../trip-form/trip-form.component';
import { tripCategoryConfig } from '../trip-categories.config';
import { Trip, UserTripDto } from '../trips.model';
import { TripsService } from '../trips.service';
import { TripOutboxService } from '../trip-outbox.service';
import { TripOutboxActionsService } from '../trip-outbox-actions.service';
import { tripDetailPath, tripLivePath, tripRootPath } from '../trips.routes.const';
import { budgetPercent, formatMoney, formatTripDateRange, isTripOngoing } from '../trips.util';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

const ALL_CARS = 'all';

/** A car-tab list item, or (all-cars page) one that also says which car it belongs to. */
type ListTrip = Trip & Partial<Pick<UserTripDto, 'car_label'>>;

interface TripCardVm {
  trip: ListTrip;
  /** Shown in the meta line on the all-cars page when there is more than one car. */
  carLabel: string | null;
  total: string;
  dateRange: string;
  ongoing: boolean;
  /** Explicitly finished by the user (overrides the date-based ongoing state). */
  finished: boolean;
  budgetPercent: number | null;
  /** 'ok' | 'warn' (>90%) | 'over' (>100%) */
  budgetState: 'ok' | 'warn' | 'over';
  segments: { colorVar: string; percent: number; labelKey: string }[];
}

/**
 * A car's trip list (`cars/details/:id/calatorii`) and, without the `:id` param, the all-cars page
 * (`/main/trips`, optional `?carId=`).
 */
@Component({
  selector: 'app-trips-list',
  templateUrl: 'trips-list.component.html',
  styleUrls: ['./trips-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonContent,
    IonFab,
    IonFabButton,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    ActionListRowComponent,
    DropdownComponent,
    TripFormComponent,
    TranslocoPipe,
  ],
})
export class TripsListComponent implements OnInit, ViewWillEnter, ViewWillLeave {
  private readonly _route = inject(ActivatedRoute);
  private readonly _navCtrl = inject(NavController);
  private readonly _alertCtrl = inject(AlertController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _tripsService = inject(TripsService);
  private readonly _offline = inject(OfflineStore);
  private readonly _outbox = inject(TripOutboxService);
  private readonly _outboxActions = inject(TripOutboxActionsService);
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _fabAction = inject(FabActionService);
  private readonly _router = inject(Router);
  private readonly _prefs = inject(NavigationPreferencesService);
  private readonly _singleCar = inject(SingleCarService);
  /** Page FAB is redundant while the shell "+" shows and has an action (see DeviceContextService.pageFabHidden). */
  readonly device = inject(DeviceContextService);

  @ViewChild('headerActionsTpl') private _headerActionsTpl!: TemplateRef<unknown>;

  carId = 0;
  readonly allMode = !this._route.snapshot.paramMap.has('id');
  private readonly _queryParams = toSignal(this._route.queryParamMap, {
    initialValue: this._route.snapshot.queryParamMap,
  });
  private readonly _viewActive = signal(false);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly trips = signal<ListTrip[]>([]);
  readonly formOpen = signal(false);
  readonly editingTrip = signal<Trip | null>(null);

  /** All-cars page: the `?carId=` filter, else null. */
  readonly filterCarId = computed<number | null>(() => {
    const raw = Number(this._queryParams().get('carId'));
    return this.allMode && Number.isInteger(raw) && raw > 0 ? raw : null;
  });
  readonly cars = this._singleCar.activeCars;
  readonly carOptions = computed<DropdownOption[]>(() => [
    { value: ALL_CARS, label: this._transloco.translate('trips.allCars') },
    ...this.cars().map(c => ({ value: c.id, label: c.nickname || `${c.make} ${c.model}` })),
  ]);
  readonly selectedCar = computed<string | number>(() => this.filterCarId() ?? ALL_CARS);
  /** Creating needs a car: always true on a car's own tab. */
  readonly canAdd = computed(() => !this.allMode || this.cars().length > 0);

  readonly cards = computed<TripCardVm[]>(() => {
    const filter = this.filterCarId();
    const showCar = this.allMode && filter === null && this.cars().length > 1;
    return this.trips()
      .filter(t => filter === null || t.car_id === filter)
      .map(t => this._toCard(t, showCar));
  });

  /** Refused items whose trip cannot be opened any more: this is the only place left to reach them. */
  readonly stranded = computed(() => {
    // Only the all-cars list, once loaded, proves that a trip is not there.
    const known = this.allMode && !this.loading() && !this.loadFailed() ? new Set(this.trips().map(t => t.id)) : null;
    return this._outbox
      .mine()
      .filter(i => i.state === 'attention' && (i.errorStatus === 404 || (known !== null && !known.has(i.tripId))));
  });

  // Form state for a new trip on the all-cars page.
  readonly formCarId = signal(0);
  /** Cars to choose from in the form; empty when the car is already decided. */
  readonly formCars = signal<CarDto[]>([]);

  constructor() {
    // Shell "+": follows the car list, which may still be loading when the page is entered.
    effect(() => {
      if (!this._viewActive()) return;
      if (this.canAdd()) this._fabAction.set({ run: () => this.openCreate(), ariaLabelKey: 'trips.newTrip' });
      else this._fabAction.clear();
    });
    addIcons({ add, addOutline, alertCircleOutline, carOutline, mapOutline, speedometerOutline, walletOutline });
  }

  ngOnInit(): void {
    this.carId = Number(this._route.snapshot.paramMap.get('id'));
    this._offline.reload$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => {
      if (this._viewActive()) this.load();
    });
  }

  // IonicRouteStrategy caches routed pages — set up / tear down shell state with the Ionic hooks.
  ionViewWillEnter(): void {
    this._headerActions.setTitle(this._transloco.translate('trips.title'));
    this._headerActions.set(this._headerActionsTpl);
    this._viewActive.set(true);
    this.load();
  }

  ionViewWillLeave(): void {
    this._viewActive.set(false);
    this._headerActions.clearTitle();
    this._headerActions.clear();
    this._fabAction.clear();
  }

  load(done?: () => void): void {
    const request$: Observable<ListTrip[]> = this.allMode
      ? this._tripsService.getAllTrips()
      : this._tripsService.getTripsForCar(this.carId);
    request$.subscribe({
      next: trips => {
        this.trips.set(this._sorted(trips));
        this.loadFailed.set(false);
        this.loading.set(false);
        done?.();
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
        done?.();
      },
    });
  }

  onRefresh(event: CustomEvent): void {
    this.load(() => (event.target as HTMLIonRefresherElement).complete());
  }

  openCreate(): void {
    if (!this.canAdd()) return;
    this.editingTrip.set(null);
    this._prepareNewTripCar();
    this.formOpen.set(true);
  }

  openEdit(trip: Trip): void {
    this.editingTrip.set(trip);
    this.formCarId.set(trip.car_id);
    this.formCars.set([]);
    this.formOpen.set(true);
  }

  onCarFilter(value: string | number): void {
    void this._router.navigate([], {
      relativeTo: this._route,
      queryParams: { carId: value === ALL_CARS ? null : value },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Car tab: that car. All cars: the filtered one, else the only one, else a choice (ongoing trip's car or favourite preselected). */
  private _prepareNewTripCar(): void {
    this.formCars.set([]);
    if (!this.allMode) {
      this.formCarId.set(this.carId);
      return;
    }
    const cars = this.cars();
    const filtered = this.filterCarId();
    if (filtered !== null && cars.some(c => c.id === filtered)) {
      this.formCarId.set(filtered);
      return;
    }
    this.formCarId.set(pickAddCarId(
      [this._prefs.defaultAddCarId(), this._prefs.favoriteCarId()],
      cars.map(c => c.id),
    ) ?? cars[0].id);
    if (cars.length > 1) this.formCars.set(cars);
  }

  openStranded(): void {
    void this._outboxActions.openList(this.stranded());
  }

  /** Live screen without a preselected trip (it picks the ongoing one). */
  openLive(): void {
    void this._navCtrl.navigateForward(tripLivePath());
  }

  openDetail(trip: Trip): void {
    // All-cars page: the root route, which keeps the bottom bar on screen.
    void this._navCtrl.navigateForward(this.allMode ? tripRootPath(trip.id) : tripDetailPath(this.carId, trip.id));
  }

  onFormClosed(): void {
    this.formOpen.set(false);
    this.editingTrip.set(null);
  }

  onFormSaved(saved: Trip): void {
    this.onFormClosed();
    const wasNew = !this.trips().some(t => t.id === saved.id);
    // The save response may lack `summary` — reload so cards always show real totals.
    this.load();
    if (wasNew) this.openDetail(saved);
  }

  onRowAction(action: ListRowAction, trip: Trip): void {
    if (action === 'view') this.openDetail(trip);
    else if (action === 'edit') this.openEdit(trip);
    else if (action === 'delete') void this.confirmDelete(trip);
  }

  async confirmDelete(trip: Trip): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('trips.delete.header'),
      message: this._transloco.translate('trips.delete.message', { name: trip.name }),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.delete'),
          role: 'destructive',
          handler: () => this._delete(trip),
        },
      ],
    });
    await alert.present();
  }

  private _delete(trip: Trip): void {
    this._tripsService.deleteTrip(trip.id).subscribe({
      next: () => this.trips.update(list => list.filter(t => t.id !== trip.id)),
      error: () => this.load(),
    });
  }

  /** Ongoing first, then newest start date first. */
  private _sorted(trips: ListTrip[]): ListTrip[] {
    return [...trips].sort((a, b) => {
      const oa = !a.finished_at && isTripOngoing(a) ? 1 : 0;
      const ob = !b.finished_at && isTripOngoing(b) ? 1 : 0;
      if (oa !== ob) return ob - oa;
      return b.start_date.localeCompare(a.start_date);
    });
  }

  private _toCard(trip: ListTrip, showCar: boolean): TripCardVm {
    const summary = trip.summary;
    const total = summary?.total ?? 0;
    const pct = budgetPercent(trip);
    const segments = (summary?.by_category ?? [])
      .filter(c => c.total > 0 && total > 0)
      .sort((a, b) => b.total - a.total)
      .map(c => {
        const cfg = tripCategoryConfig(c.category);
        return { colorVar: cfg.colorVar, labelKey: cfg.labelKey, percent: (c.total / total) * 100 };
      });
    return {
      trip,
      carLabel: showCar ? (trip.car_label ?? null) : null,
      total: formatMoney(total, trip.currency),
      dateRange: formatTripDateRange(trip),
      ongoing: !trip.finished_at && isTripOngoing(trip),
      finished: !!trip.finished_at,
      budgetPercent: pct,
      budgetState: pct != null && pct > 100 ? 'over' : pct != null && pct > 90 ? 'warn' : 'ok',
      segments,
    };
  }
}
