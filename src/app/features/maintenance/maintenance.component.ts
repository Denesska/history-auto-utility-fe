import { ActionListRowComponent } from '@hau/shared/component/action-list-row/action-list-row.component';
import {
  AsyncPipe,
  DecimalPipe,
  NgClass,
  NgTemplateOutlet,
} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  TemplateRef,
  ViewChild,
  signal,
  inject,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  CarDto,
  MaintenanceRecordDto,
  ServiceType,
} from '@hau/autogenapi/models';
import { AddMaintenancePanelComponent } from '@hau/features/maintenance/add-maintenance-panel/add-maintenance-panel.component';
import {
  SERVICE_TYPE_CONFIG,
  serviceTypeConfig,
} from '@hau/features/maintenance/service-type.config';
import { MaintenanceFacade } from '@hau/features/maintenance/state/maintenance.facade';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { FabActionService } from '@hau/core/fab-action.service';
import {
  DropdownComponent,
  DropdownOption,
} from '@hau/shared/component/dropdown/dropdown.component';
import {
  SERVICE_GROUPS,
  ServiceGroupConfig,
  ServiceGroupKey,
  groupsOfRecord,
  primaryGroupOfRecord,
  serviceGroupConfig,
} from '@hau/shared/config/service-group.config';
import { FUEL_PUMP_ICON_NAME, FUEL_PUMP_ICON_SRC } from '@hau/shared/icons/fuel-pump.icon';
import { PLAN_ITEM_CONFIG } from '@hau/shared/config/plan-item.catalog';
import { PullToRefreshService } from '@hau/core/pull-to-refresh.service';
import { CARS_ROUTES } from '@hau/features/cars';
import {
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
import {
  add,
  addOutline,
  waterOutline,
  shieldCheckmarkOutline,
  settingsOutline,
  batteryChargingOutline,
  constructOutline,
  colorFilterOutline,
  flashOutline,
  checkmarkCircleOutline,
  trashOutline,
  calendarOutline,
  speedometerOutline,
  timeOutline,
  listOutline,
  buildOutline,
  carOutline,
  discOutline,
  attachOutline,
  receiptOutline,
  repeatOutline,
  cogOutline,
  swapVerticalOutline,
  thermometerOutline,
  carSportOutline,
  chevronDownOutline,
  chevronForwardOutline,
  checkmarkOutline,
} from 'ionicons/icons';
import { combineLatest, map } from 'rxjs';
import { toObservable } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { intlLocale } from '@hau/shared/utils/locale.util';
import { DeviceContextService } from '@hau/core/device/device-context.service';

export type Tab = 'all' | 'upcoming' | 'history';

@Component({
  selector: 'app-maintenance',
  templateUrl: 'maintenance.component.html',
  styleUrls: ['./maintenance.component.scss'],
  imports: [
    ActionListRowComponent,
    AsyncPipe,
    DecimalPipe,
    NgClass,
    NgTemplateOutlet,
    IonContent,
    IonFab,
    IonFabButton,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    AddMaintenancePanelComponent,
    DropdownComponent,
    TranslocoPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceComponent
  implements OnInit, ViewWillEnter, ViewWillLeave
{
  /** Page FAB is redundant while the shell "+" shows and has an action (see DeviceContextService.pageFabHidden). */
  readonly device = inject(DeviceContextService);
  @ViewChild('headerActionsTpl')
  private _headerActionsTpl!: TemplateRef<unknown>;
  readonly cars$ = this._facade.cars$;
  readonly loading$ = this._facade.loading$;
  readonly submitting$ = this._facade.submitting$;
  readonly selectedCar$ = this._facade.selectedCar$;
  /** Dropdown value of the "All cars" option (car ids are numbers, so this can't collide). */
  readonly ALL_CARS = 'all';
  /**
   * "All cars" filter chosen (the default on the global route without `?carId=`). Only takes
   * effect with more than one car — `viewAll$` below — since "all" of one car is just that car.
   */
  readonly allMode = signal(false);
  private _cars: CarDto[] = [];
  readonly viewAll$ = combineLatest([this._facade.cars$, toObservable(this.allMode)]).pipe(
    map(([cars, all]) => {
      this._cars = cars;
      return all && cars.length > 1;
    }),
  );
  readonly records$ = combineLatest([
    this._facade.recordsForSelectedCar$,
    this._facade.records$,
    this.viewAll$,
  ]).pipe(map(([forCar, every, all]) => (all ? every : forCar)));

  readonly stats$ = this.records$.pipe(map(recs => this._computeStats(recs)));

  readonly activeTab = signal<Tab>('all');
  readonly addPanelOpen = signal(false);
  readonly editingRecord = signal<MaintenanceRecordDto | null>(null);
  /** Selected service groups (OR filter). */
  readonly filterGroups = signal<ReadonlySet<ServiceGroupKey>>(new Set());
  /** True once the user entered multi-select (long press / checkbox / Ctrl-click): taps then toggle instead of replace. */
  readonly multiSelect = signal(false);
  /** While a group filter is on, every year is open; these are the ones the user collapsed. */
  readonly collapsedYears = signal<ReadonlySet<number>>(new Set());
  private _longPressTimer?: ReturnType<typeof setTimeout>;
  private _longPressed = false;
  /** History accordion: the year the user opened; undefined = default (newest year), null = all collapsed. */
  readonly openYear = signal<number | null | undefined>(undefined);
  readonly serviceTypeFilter = signal<ServiceType | null>(null);
  readonly isScoped = signal(false);

  readonly serviceTypeCategories = SERVICE_TYPE_CONFIG;
  readonly serviceTypeConfig = serviceTypeConfig;

  constructor(
    private readonly _facade: MaintenanceFacade,
    private readonly _route: ActivatedRoute,
    private readonly _transloco: TranslocoService,
    private readonly _pullToRefresh: PullToRefreshService,
    private readonly _navCtrl: NavController,
    private readonly _headerActions: HeaderActionsService,
    private readonly _fabAction: FabActionService,
  ) {
    addIcons({
      [FUEL_PUMP_ICON_NAME]: FUEL_PUMP_ICON_SRC,
      add,
      addOutline,
      chevronDownOutline,
      chevronForwardOutline,
      checkmarkOutline,
      waterOutline,
      shieldCheckmarkOutline,
      settingsOutline,
      batteryChargingOutline,
      constructOutline,
      colorFilterOutline,
      flashOutline,
      checkmarkCircleOutline,
      trashOutline,
      calendarOutline,
      speedometerOutline,
      timeOutline,
      listOutline,
      buildOutline,
      carOutline,
      discOutline,
      attachOutline,
      receiptOutline,
      repeatOutline,
      cogOutline,
      swapVerticalOutline,
      thermometerOutline,
      carSportOutline,
    });
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    if (!this.isScoped()) this._applyCarIdParam();
    this._headerActions.setTitle(
      this._transloco.translate('maintenance.title'),
    );
    this._headerActions.set(this._headerActionsTpl);
    this._fabAction.set({
      run: () => this.openAddPanel(),
      ariaLabelKey: 'nav.fab.addMaintenance',
    });
  }

  ionViewWillLeave(): void {
    this._headerActions.clearTitle();
    this._headerActions.clear();
    this._fabAction.clear();
  }

  ngOnInit(): void {
    // Scoped route (cars/details/:id/istoric) locks the car and hides the selector;
    // the global route (/main/maintenance) falls back to the ?carId= query param.
    const scopedCarId = this._route.snapshot.paramMap.get('id');
    this.isScoped.set(scopedCarId != null);
    if (scopedCarId != null) {
      this._facade.selectCar(Number(scopedCarId));
      this.activeTab.set('history');
    } else {
      this._applyCarIdParam();
    }
    this._facade.loadAll();
  }

  /** Last `?carId=` applied — the cached page re-applies only when the URL's value changed (keeps a manual dropdown choice otherwise). */
  private _appliedCarParam: string | null | undefined = undefined;

  private _applyCarIdParam(): void {
    const carId = this._route.snapshot.queryParamMap.get('carId');
    if (carId === this._appliedCarParam) return;
    this._appliedCarParam = carId;
    if (carId) {
      this.allMode.set(false);
      this._facade.selectCar(Number(carId));
      this.activeTab.set('history');
    } else {
      this.allMode.set(true);
    }
  }

  onRefresh(event: Event): void {
    this._pullToRefresh.refresh(event);
  }

  setTab(tab: Tab): void {
    this.activeTab.set(tab);
    this.clearGroups();
    this.serviceTypeFilter.set(null);
  }

  selectCar(car: CarDto): void {
    this._facade.selectCar(car.id);
  }

  carOptions(cars: CarDto[]): DropdownOption[] {
    const options: DropdownOption[] = cars.map(c => ({
      value: c.id,
      label: c.year
        ? `${c.make} ${c.model} · ${c.year}`
        : `${c.make} ${c.model}`,
    }));
    if (cars.length > 1) {
      options.unshift({ value: this.ALL_CARS, label: this._transloco.translate('maintenance.allCars') });
    }
    return options;
  }

  /** Car name for a record row, only in "All cars" mode (`''` otherwise). */
  carLabelFor(carId: number, viewAll: boolean | null): string {
    if (!viewAll) return '';
    const car = this._cars.find(c => c.id === carId);
    return car ? (car.nickname || `${car.make} ${car.model}`) : '';
  }

  onCarChange(value: string | number, cars: CarDto[]): void {
    const isAll = value === this.ALL_CARS;
    this.allMode.set(isAll);
    if (isAll) return;
    const car = cars.find(c => c.id === Number(value));
    if (car) this.selectCar(car);
  }

  openAddPanel(): void {
    this.editingRecord.set(null);
    this.addPanelOpen.set(true);
  }

  openEditPanel(rec: MaintenanceRecordDto): void {
    this.editingRecord.set(rec);
    this.addPanelOpen.set(true);
  }

  onPanelClosed(): void {
    this.addPanelOpen.set(false);
    this.editingRecord.set(null);
  }

  onRecordCreated(): void {
    this.addPanelOpen.set(false);
    this.editingRecord.set(null);
  }

  deleteRecord(id: number): void {
    this._facade.deleteRecord(id);
  }

  private _setGroups(next: Set<ServiceGroupKey>): void {
    this.filterGroups.set(next);
    this.multiSelect.set(this.multiSelect() && next.size > 0);
    this.collapsedYears.set(new Set());
  }

  clearGroups(): void {
    this._setGroups(new Set());
  }

  /** Add/remove one group while keeping the others selected. */
  toggleGroupMulti(key: ServiceGroupKey): void {
    const next = new Set(this.filterGroups());
    if (!next.delete(key)) next.add(key);
    this._setGroups(next);
    this.multiSelect.set(next.size > 0);
  }

  /** Plain tap: replaces the selection (or toggles it off); in multi-select mode or with Ctrl/Cmd/Shift it adds/removes. */
  onGroupClick(key: ServiceGroupKey, event: MouseEvent): void {
    if (this._longPressed) {
      this._longPressed = false;
      return;
    }
    if (this.multiSelect() || event.ctrlKey || event.metaKey || event.shiftKey) {
      this.toggleGroupMulti(key);
      return;
    }
    const cur = this.filterGroups();
    this._setGroups(cur.size === 1 && cur.has(key) ? new Set() : new Set([key]));
  }

  /** Touch/pen long press starts multi-select (a mouse uses Ctrl-click or the checkbox instead). */
  onGroupPointerDown(key: ServiceGroupKey, event: PointerEvent): void {
    if (event.pointerType === 'mouse') return;
    this.cancelLongPress();
    this._longPressTimer = setTimeout(() => {
      this._longPressTimer = undefined;
      this._longPressed = true;
      this.toggleGroupMulti(key);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(12);
    }, 450);
  }

  cancelLongPress(): void {
    if (this._longPressTimer) clearTimeout(this._longPressTimer);
    this._longPressTimer = undefined;
  }

  /** Selected groups that still have records (a deleted last record drops out of the selection). */
  activeGroups(records: MaintenanceRecordDto[]): ReadonlySet<ServiceGroupKey> {
    const sel = this.filterGroups();
    if (!sel.size) return sel;
    const present = new Set<ServiceGroupKey>();
    for (const r of records) for (const g of groupsOfRecord(r)) present.add(g);
    return new Set([...sel].filter(k => present.has(k)));
  }

  /** Groups that have at least one record, in display order, with their record counts. */
  availableGroups(records: MaintenanceRecordDto[]): (ServiceGroupConfig & { count: number })[] {
    const counts = new Map<ServiceGroupKey, number>();
    for (const r of records) {
      for (const g of groupsOfRecord(r)) counts.set(g, (counts.get(g) ?? 0) + 1);
    }
    // Most frequent first; the stable sort keeps the logical group order on ties.
    return SERVICE_GROUPS.filter(g => counts.has(g.key))
      .map(g => ({ ...g, count: counts.get(g.key)! }))
      .sort((a, b) => b.count - a.count);
  }

  /** Group icons shown under a multi-job record (only when it spans more than one group). */
  recordGroups(rec: MaintenanceRecordDto): ServiceGroupConfig[] {
    const keys = groupsOfRecord(rec);
    return keys.length > 1 ? keys.map(k => serviceGroupConfig(k)) : [];
  }

  recordIcon(rec: MaintenanceRecordDto): string {
    return primaryGroupOfRecord(rec).icon;
  }

  recordIconClass(rec: MaintenanceRecordDto): string {
    return 'ri-grp--' + primaryGroupOfRecord(rec).key.toLowerCase();
  }

  toggleServiceTypeFilter(type: ServiceType): void {
    this.serviceTypeFilter.update(current => (current === type ? null : type));
  }

  getYearForRecord(rec: MaintenanceRecordDto): number {
    return new Date(rec.service_date).getFullYear();
  }

  isNewYearGroup(records: MaintenanceRecordDto[], index: number): boolean {
    if (index === 0) return true;
    return (
      this.getYearForRecord(records[index]) !==
      this.getYearForRecord(records[index - 1])
    );
  }

  /** The year currently expanded among the shown records (falls back to the newest one). */
  expandedYear(records: MaintenanceRecordDto[]): number | null {
    const chosen = this.openYear();
    if (chosen === null) return null;
    if (chosen !== undefined && records.some(r => this.getYearForRecord(r) === chosen)) return chosen;
    return records.length ? this.getYearForRecord(records[0]) : null;
  }

  /** History years: one open at a time, except while a group filter is on — then all are open unless collapsed. */
  isYearOpen(year: number, shown: MaintenanceRecordDto[], all: MaintenanceRecordDto[]): boolean {
    if (this.activeGroups(all).size) return !this.collapsedYears().has(year);
    return this.expandedYear(shown) === year;
  }

  toggleYear(year: number, shown: MaintenanceRecordDto[], all: MaintenanceRecordDto[]): void {
    if (this.activeGroups(all).size) {
      const next = new Set(this.collapsedYears());
      if (!next.delete(year)) next.add(year);
      this.collapsedYears.set(next);
      return;
    }
    this.openYear.set(this.expandedYear(shown) === year ? null : year);
  }

  getYearSummary(
    records: MaintenanceRecordDto[],
    year: number,
  ): { count: number; total: number } {
    const yearRecords = records.filter(r => this.getYearForRecord(r) === year);
    return {
      count: yearRecords.length,
      // cost_ron (not the raw cost) so a non-RON record doesn't get added in straight —
      // same reasoning as reports.component.ts and fleet-cost.service.ts's SQL sums.
      total: yearRecords.reduce((sum, r) => sum + (r.cost_ron ?? r.cost ?? 0), 0),
    };
  }

  getUpcoming(records: MaintenanceRecordDto[]): MaintenanceRecordDto[] {
    const now = Date.now();
    return records
      .filter(r => r.expiry_date && new Date(r.expiry_date).getTime() > now)
      .sort(
        (a, b) =>
          new Date(a.expiry_date!).getTime() -
          new Date(b.expiry_date!).getTime(),
      );
  }

  getFiltered(records: MaintenanceRecordDto[]): MaintenanceRecordDto[] {
    const now = Date.now();
    const groups = this.activeGroups(records);
    let list = groups.size ? records.filter(r => groupsOfRecord(r).some(g => groups.has(g))) : records;

    const serviceTypeFilter = this.serviceTypeFilter();
    if (serviceTypeFilter) {
      list = list.filter(r => r.service_type === serviceTypeFilter);
    }

    switch (this.activeTab()) {
      case 'upcoming':
        return list
          .filter(r => r.expiry_date && new Date(r.expiry_date).getTime() > now)
          .sort(
            (a, b) =>
              new Date(a.expiry_date!).getTime() -
              new Date(b.expiry_date!).getTime(),
          );
      default:
        return [...list].sort(
          (a, b) =>
            new Date(b.service_date).getTime() -
            new Date(a.service_date).getTime(),
        );
    }
  }

  getPriorityLabel(
    record: MaintenanceRecordDto,
  ): { label: string; css: string } | null {
    if (!record.expiry_date) return null;
    const days = Math.ceil(
      (new Date(record.expiry_date).getTime() - Date.now()) / 86400000,
    );
    if (days <= 0)
      return {
        label: this._transloco.translate('maintenance.priority.expired'),
        css: 'badge--expired',
      };
    if (days <= 14)
      return {
        label: this._transloco.translate('maintenance.priority.urgent'),
        css: 'badge--high',
      };
    if (days <= 45)
      return {
        label: this._transloco.translate('maintenance.priority.medium'),
        css: 'badge--medium',
      };
    return null;
  }

  getDaysLeft(record: MaintenanceRecordDto): string {
    if (!record.expiry_date) return '';
    const days = Math.ceil(
      (new Date(record.expiry_date).getTime() - Date.now()) / 86400000,
    );
    if (days <= 0)
      return this._transloco.translate('maintenance.daysLeft.expired');
    return days === 1
      ? this._transloco.translate('maintenance.daysLeft.oneDay')
      : this._transloco.translate('maintenance.daysLeft.days', { count: days });
  }

  /**
   * Row title: what was actually changed (ticked items + custom jobs). Records with no
   * items (fuel, legacy) fall back to the name of their group.
   */
  recordTitle(rec: MaintenanceRecordDto): string {
    const labels = [
      ...(rec.plan_items ?? []).map(k =>
        PLAN_ITEM_CONFIG[k] ? this._transloco.translate(PLAN_ITEM_CONFIG[k].labelKey) : k,
      ),
      ...(rec.custom_items ?? []),
    ];
    if (!labels.length) {
      return this._transloco.translate(primaryGroupOfRecord(rec).labelKey);
    }
    return labels.length > 2
      ? `${labels[0]}, ${labels[1]} +${labels.length - 2}`
      : labels.join(', ');
  }

  /** Drops every active filter (groups + work type). */
  clearFilters(): void {
    this.clearGroups();
    this.serviceTypeFilter.set(null);
  }

  hasActiveFilters(allRecords: MaintenanceRecordDto[]): boolean {
    return this.activeGroups(allRecords).size > 0 || this.serviceTypeFilter() !== null;
  }

  /** Summary tiles are shortcuts: each one jumps to where its number comes from. */
  onStatTile(kind: 'oil' | 'total' | 'next' | 'car', stats: { lastOilRecord: MaintenanceRecordDto | null }, carId?: number): void {
    switch (kind) {
      case 'oil':
        if (stats.lastOilRecord) this.navigateToRecordDetail(stats.lastOilRecord);
        break;
      case 'next':
        this.setTab('upcoming');
        this.scrollToList();
        break;
      case 'total':
        this.setTab('all');
        this.scrollToList();
        break;
      case 'car':
        if (carId != null) void this._navCtrl.navigateForward(`${CARS_ROUTES.details.fullPath}/${carId}`);
        break;
    }
  }

  scrollToList(): void {
    setTimeout(() => document.getElementById('mn-records-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  navigateToRecordDetail(rec: MaintenanceRecordDto): void {
    void this._navCtrl.navigateForward(
      `${CARS_ROUTES.details.fullPath}/${rec.car_id}/${CARS_ROUTES.istoric.path}/${rec.id}`,
    );
  }

  formatMileage(val: number | null | undefined): string {
    if (val == null) return '—';
    return Number(val).toLocaleString() + ' km';
  }

  formatDate(dateStr: string | null | undefined): string {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString(intlLocale(), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  private _computeStats(records: MaintenanceRecordDto[]) {
    const oilRecords = records
      .filter(r => r.plan_items?.includes('ENGINE_OIL'))
      .sort(
        (a, b) =>
          new Date(b.service_date).getTime() -
          new Date(a.service_date).getTime(),
      );

    const now = Date.now();
    const upcoming = records
      .filter(r => r.expiry_date && new Date(r.expiry_date).getTime() > now)
      .sort(
        (a, b) =>
          new Date(a.expiry_date!).getTime() -
          new Date(b.expiry_date!).getTime(),
      );

    return {
      lastOilRecord: oilRecords[0] ?? null,
      lastOilDate: oilRecords[0]?.service_date ?? null,
      lastOilMileage: oilRecords[0]?.mileage ?? null,
      totalRecords: records.length,
      nextServiceDate: upcoming[0]?.expiry_date ?? null,
      nextServiceDays: upcoming[0]?.expiry_date
        ? Math.ceil(
            (new Date(upcoming[0].expiry_date).getTime() - now) / 86400000,
          )
        : null,
    };
  }
}
