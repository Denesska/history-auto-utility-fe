import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal, TemplateRef, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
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
import { add, addOutline, alertCircleOutline, mapOutline, speedometerOutline, walletOutline } from 'ionicons/icons';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { FabActionService } from '@hau/core/fab-action.service';
import { DeviceContextService } from '@hau/core/device/device-context.service';
import { ActionListRowComponent, ListRowAction } from '@hau/shared/component/action-list-row/action-list-row.component';
import { TripFormComponent } from '../trip-form/trip-form.component';
import { tripCategoryConfig } from '../trip-categories.config';
import { Trip } from '../trips.model';
import { TripsService } from '../trips.service';
import { tripDetailPath, tripLivePath } from '../trips.routes.const';
import { budgetPercent, formatMoney, formatTripDateRange, isTripOngoing } from '../trips.util';

interface TripCardVm {
  trip: Trip;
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
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _fabAction = inject(FabActionService);
  /** Page FAB is redundant while the shell "+" shows and has an action (see DeviceContextService.pageFabHidden). */
  readonly device = inject(DeviceContextService);

  @ViewChild('headerActionsTpl') private _headerActionsTpl!: TemplateRef<unknown>;

  carId = 0;
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly trips = signal<Trip[]>([]);
  readonly formOpen = signal(false);
  readonly editingTrip = signal<Trip | null>(null);

  readonly cards = computed<TripCardVm[]>(() => this.trips().map(t => this._toCard(t)));

  constructor() {
    addIcons({ add, addOutline, alertCircleOutline, mapOutline, speedometerOutline, walletOutline });
  }

  ngOnInit(): void {
    this.carId = Number(this._route.snapshot.paramMap.get('id'));
  }

  // IonicRouteStrategy caches routed pages — set up / tear down shell state with the Ionic hooks.
  ionViewWillEnter(): void {
    this._headerActions.setTitle(this._transloco.translate('trips.title'));
    this._headerActions.set(this._headerActionsTpl);
    this._fabAction.set({ run: () => this.openCreate(), ariaLabelKey: 'trips.newTrip' });
    this.load();
  }

  ionViewWillLeave(): void {
    this._headerActions.clearTitle();
    this._headerActions.clear();
    this._fabAction.clear();
  }

  load(done?: () => void): void {
    this._tripsService.getTripsForCar(this.carId).subscribe({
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
    this.editingTrip.set(null);
    this.formOpen.set(true);
  }

  openEdit(trip: Trip): void {
    this.editingTrip.set(trip);
    this.formOpen.set(true);
  }

  /** Live screen without a preselected trip (it picks the ongoing one). */
  openLive(): void {
    void this._navCtrl.navigateForward(tripLivePath());
  }

  openDetail(trip: Trip): void {
    void this._navCtrl.navigateForward(tripDetailPath(this.carId, trip.id));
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
  private _sorted(trips: Trip[]): Trip[] {
    return [...trips].sort((a, b) => {
      const oa = !a.finished_at && isTripOngoing(a) ? 1 : 0;
      const ob = !b.finished_at && isTripOngoing(b) ? 1 : 0;
      if (oa !== ob) return ob - oa;
      return b.start_date.localeCompare(a.start_date);
    });
  }

  private _toCard(trip: Trip): TripCardVm {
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
