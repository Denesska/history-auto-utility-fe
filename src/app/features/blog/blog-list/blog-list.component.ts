import { JournalReaderService } from '../data/journal-reader.service';
import { inject, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ViewModeService } from '@hau/core/view-mode.service';
import { ViewModeToggleComponent } from '@hau/shared/component/view-mode-toggle/view-mode-toggle.component';
import { BlogEntryItemComponent } from '../blog-entry-item/blog-entry-item.component';
import {
  Component,
  HostListener,
  OnInit,
  TemplateRef,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController, ViewWillEnter, ViewWillLeave } from '@ionic/angular';
import { PullToRefreshService } from '@hau/core/pull-to-refresh.service';
import { BootstrapFacade } from '@hau/shared/state/bootstrap/bootstrap.facade';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { FabActionService } from '@hau/core/fab-action.service';
import {
  AlertController,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  addOutline,
  chevronDownOutline,
  pinOutline,
  searchOutline,
  optionsOutline,
  createOutline,
  bookmarkOutline,
  trashOutline,
  chevronForwardOutline,
  carOutline,
  constructOutline,
  mapOutline,
  waterOutline,
  flashOutline,
  shieldCheckmarkOutline,
  alertCircleOutline,
  albumsOutline,
} from 'ionicons/icons';
import { CarDto } from '@hau/autogenapi/models';
import { BlogEntryDto, BlogTagDto } from '@hau/autogenapi/models';
import { BlogFacade } from '@hau/features/blog/state/blog.facade';
import {
  DropdownComponent,
  DropdownOption,
} from '@hau/shared/component/dropdown/dropdown.component';
import {
  VehicleEntryCategory,
  VEHICLE_ENTRY_CATEGORY_LABELS,
  VEHICLE_ENTRY_CATEGORIES,
  VEHICLE_CATEGORY_CHIPS_PRIMARY,
  carGradient,
} from '@hau/features/blog/models/blog.model';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { combineLatest } from 'rxjs';
import { DeviceContextService } from '@hau/core/device/device-context.service';

import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { JournalListFocus } from '../data/journal-list-focus';

type SortOrder = 'newest' | 'oldest';

export interface CarTab {
  key: string;
  label: string;
  carId: number | null;
}

@Component({
  selector: 'app-blog-list',
  templateUrl: 'blog-list.component.html',
  styleUrls: ['./blog-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ViewModeToggleComponent,
    BlogEntryItemComponent,
    IonContent,
    IonFab,
    IonFabButton,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    DropdownComponent,
    LoaderComponent,
    TranslocoPipe,
  ],
})
export class BlogListComponent implements OnInit, ViewWillEnter, ViewWillLeave {
  private readonly _destroyRef = inject(DestroyRef);
  readonly reader = inject(JournalReaderService);
  /** Page FAB is redundant while the shell "+" shows and has an action (see DeviceContextService.pageFabHidden). */
  readonly device = inject(DeviceContextService);
  readonly viewModeService = inject(ViewModeService);
  readonly viewMode = toSignal(this.viewModeService.viewMode$, {
    initialValue: this.viewModeService.viewMode,
  });

  onEntryAction(
    action: 'view' | 'edit' | 'delete' | 'pin' | 'copy' | 'hide',
    entry: BlogEntryDto,
  ): void {
    if (action === 'view') this.viewEntry(entry);
    if (action === 'edit')
      void this.navCtrl.navigateForward(`/main/blog/${entry.id}/edit`, {
        animated: false,
      });
    if (action === 'delete') void this._confirmDelete(entry);
    if (action === 'pin') this.blogFacade.togglePin(entry.id);
    if (action === 'copy') void this.reader.editCopy(entry.id);
    if (action === 'hide') void this.reader.confirmRemove(entry.id, () => this.blogFacade.loadEntries());
  }

  private async _confirmDelete(entry: BlogEntryDto): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('blog.deleteAlert.header'),
      message: this._transloco.translate('blog.deleteAlert.message'),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.delete'),
          role: 'destructive',
          handler: () => {
            this.blogFacade.deleteEntry(entry.id);
          },
        },
      ],
    });
    await alert.present();
  }

  @ViewChild('headerActionsTpl')
  private _headerActionsTpl!: TemplateRef<unknown>;

  readonly VEHICLE_ENTRY_CATEGORY_LABELS = VEHICLE_ENTRY_CATEGORY_LABELS;
  readonly VEHICLE_ENTRY_CATEGORIES = VEHICLE_ENTRY_CATEGORIES;
  readonly VEHICLE_CATEGORY_CHIPS_PRIMARY = VEHICLE_CATEGORY_CHIPS_PRIMARY;

  // ── Tab state ────────────────────────────────────────────────────
  tabs: CarTab[] = [];
  activeTabKey = 'personal';
  cars: CarDto[] = [];

  // Set when arriving via a car's own "Jurnal" tile/subnav entry (?carId=…) —
  // locks the view to that single car, no Personal tab and no switching to
  // another car, since the entry point is already car-specific.
  scopedCarId: number | null = null;
  get isScoped(): boolean {
    return this.scopedCarId !== null;
  }
  get scopedCarLabel(): string {
    const car = this.cars.find(c => c.id === this.scopedCarId);
    return car ? `${car.make} ${car.model}` : '';
  }

  get activeCarId(): number | null {
    return this.tabs.find(t => t.key === this.activeTabKey)?.carId ?? null;
  }
  get isPersonalTab(): boolean {
    return this.activeCarId === null;
  }

  // ── Filter state ─────────────────────────────────────────────────
  selectedVehicleCat: VehicleEntryCategory | 'all' = 'all';
  showMoreCats = false;
  selectedTag = '';
  sortOrder: SortOrder = 'newest';
  searchQuery = '';
  showFilterPanel = false;

  get hasActiveFilters(): boolean {
    return this.selectedTag !== '' || this.sortOrder !== 'newest';
  }

  /** Anything narrowing the list, so an empty result isn't read as an empty journal. */
  get hasAnyFilter(): boolean {
    return (
      this.selectedTag !== '' ||
      this.searchQuery.trim() !== '' ||
      this.selectedSeriesId !== null ||
      (!this.isPersonalTab && this.selectedVehicleCat !== 'all')
    );
  }

  /** The newest entry leads the page — only on the plain, unfiltered blog. */
  isFeatured(first: boolean, entry: BlogEntryDto): boolean {
    // Without a photo a large card would be mostly empty colour.
    const hasPhoto = !!(entry.cover_image_url ?? entry.images[0]);
    return first && hasPhoto && this.viewMode() === 'cards' && this.sortOrder === 'newest' && !this.hasAnyFilter;
  }

  // ── Menu state ───────────────────────────────────────────────────

  // ── Data ─────────────────────────────────────────────────────────
  private allEntries: BlogEntryDto[] = [];
  loading = false;
  selectedSeriesId: number | null = null;
  seriesChips: { id: number; title: string; count: number }[] = [];
  /** Entry id → its position in its series, oldest first. */
  partNumbers = new Map<number, number>();
  pinnedEntries: BlogEntryDto[] = [];
  filteredEntries: BlogEntryDto[] = [];
  availableTags: BlogTagDto[] = [];

  get activeCarGradient(): string {
    const car = this.cars.find(c => c.id === this.activeCarId);
    return car
      ? carGradient(car.id)
      : 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
  }

  constructor(
    private readonly navCtrl: NavController,
    private readonly blogFacade: BlogFacade,
    private readonly _transloco: TranslocoService,
    private readonly _pullToRefresh: PullToRefreshService,
    private readonly _bootstrapFacade: BootstrapFacade,
    private readonly _headerActions: HeaderActionsService,
    private readonly _fabAction: FabActionService,
    private readonly _route: ActivatedRoute,
    private readonly _alertCtrl: AlertController,
    private readonly _listFocus: JournalListFocus,
  ) {
    addIcons({
      add,
      addOutline,
      chevronDownOutline,
      pinOutline,
      searchOutline,
      optionsOutline,
      createOutline,
      bookmarkOutline,
      trashOutline,
      chevronForwardOutline,
      carOutline,
      constructOutline,
      mapOutline,
      waterOutline,
      flashOutline,
      shieldCheckmarkOutline,
      alertCircleOutline,
      albumsOutline,
    });
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    // Ionic's route-reuse strategy caches this page, so ngOnInit only runs
    // once — re-read the carId query param on every re-entry too, otherwise
    // arriving via a car's own "Jurnal" tile after having already visited the
    // unscoped list keeps the stale (unscoped) state instead of locking to
    // that car.
    this._applyScopeFromParams();
    this._openSavedEntryTab();

    this._headerActions.setTitle(this._transloco.translate('blog.title'));

    // "Add entry" affordances, per the list-screen rule in the frontend
    // CLAUDE.md. The header "+" is registered on *both* scopes but is CSS-hidden
    // below 1024px (`.blog-header-right`), because the mobile fallback below
    // 1024px is the page's own bottom-right `ion-fab.blog-fab` on either scope.
    // Both the header "+" and `.blog-fab` are hidden at ≥1024px
    // (`.hau-fab`/`.hau-bottom-tabs` in main.component.scss), so without the
    // header "+" the unscoped Jurnal had no way at all to add an entry on
    // desktop once the list was non-empty (fixed 2026-09-09).
    //
    // The shell's centre FAB (FabActionService) is registered unconditionally too,
    // same convention as maintenance.component.ts's Istoric / car-documents.component.ts —
    // whether it ever actually renders instead of/alongside `.blog-fab` is entirely down to
    // MainComponent's hideBottomNav: on the unscoped route it's always the one mobile "add"
    // affordance (`.blog-fab` only shows when `isScoped`); on a car's own Jurnal tab it only
    // renders when that tab is a chosen bottom-bar destination for this car (see "Bottom bar
    // visibility on car-scoped routes" in core/navigation/FEATURE.md) — in which case it must
    // do the same thing `.blog-fab` already does here, not sit there disabled next to a
    // working local FAB.
    this._headerActions.set(this._headerActionsTpl);
    this._fabAction.set({
      run: () => this.addEntryFromFab(),
      ariaLabelKey: 'nav.fab.addJournalEntry',
    });
  }

  ionViewWillLeave(): void {
    this._headerActions.clearTitle();
    this._headerActions.clear();
    this._fabAction.clear();
  }

  // Mirrors whichever "new entry" action the current tab's own button would
  // trigger — personal tab opens the category picker flow, a car tab creates
  // a VEHICLE entry for that car directly.
  addEntryFromFab(): void {
    // Locked to one car (its own Jurnal) is always a VEHICLE entry for that car,
    // checked before `isPersonalTab`: `tabs` is built from *owned* cars only, so
    // a shared car has no tab and `activeCarId` would come back null here.
    if (this.isScoped || !this.isPersonalTab) {
      this.newEntryFromCarTab();
    } else {
      this.navigateToNewEntry('PERSONAL');
    }
  }

  private _openSavedEntryTab(): void {
    const tab = this._listFocus.take();
    // A car's own journal stays locked to its car.
    if (tab && !this.isScoped && tab !== this.activeTabKey) this.setTab(tab);
  }

  // Re-reads the ?carId= query param and, if it changed since last time,
  // (re-)locks the view to that car (or releases the lock). Called from both
  // ngOnInit (first creation) and ionViewWillEnter (every re-entry) — see the
  // comment there for why both are needed under Ionic's route-reuse caching.
  private _applyScopeFromParams(): void {
    const carIdParam = this._route.snapshot.queryParamMap.get('carId');
    const scopedCarId = carIdParam ? Number(carIdParam) : null;
    if (scopedCarId === this.scopedCarId) return;

    this.scopedCarId = scopedCarId;
    this.activeTabKey =
      scopedCarId !== null ? `car-${scopedCarId}` : 'personal';
    this.selectedVehicleCat = 'all';
    this.selectedTag = '';
    this.selectedSeriesId = null;
    this.searchQuery = '';
    this.showFilterPanel = false;
    this.applyFilters();
  }

  ngOnInit(): void {
    this._applyScopeFromParams();

    // Cars to build tabs — already cached by BootstrapFacade, no need for a separate fetch.
    combineLatest([this._bootstrapFacade.ownedCars$, this._bootstrapFacade.sharedCars$])
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(([owned, shared]) => {
        this.cars = [...owned, ...shared.map(s => s.car).filter(c => !owned.some(o => o.id === c.id))];
        this.tabs = [
          {
            key: 'personal',
            label: this._transloco.translate('blog.tabs.personal'),
            carId: null,
          },
          ...this.cars.map(c => ({
            key: `car-${c.id}`,
            label: `${c.make} ${c.model}`,
            carId: c.id,
          })),
        ];
        if (this.scopedCarId !== null) this.activeTabKey = `car-${this.scopedCarId}`;
        this.applyFilters();
      });

    // Load all blog entries, then apply local filters
    this.blogFacade.loadEntries();
    this.blogFacade.listLoading$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(loading => (this.loading = loading));
    this.blogFacade.entries$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(entries => {
      this.allEntries = entries;
      this.applyFilters();
    });
  }

  onRefresh(event: Event): void {
    this._pullToRefresh.refresh(event, {
      before: () => this.blogFacade.loadEntries(),
    });
  }

  // ── Tab navigation ───────────────────────────────────────────────
  setTab(tabKey: string): void {
    this.activeTabKey = tabKey;
    this.selectedVehicleCat = 'all';
    this.selectedTag = '';
    this.selectedSeriesId = null;
    this.searchQuery = '';
    this.showFilterPanel = false;
    this.applyFilters();
  }

  // ── Vehicle category chip filter ─────────────────────────────────
  setVehicleCat(cat: VehicleEntryCategory | 'all'): void {
    this.selectedVehicleCat = cat;
    this.applyFilters();
  }

  toggleMoreCats(event: MouseEvent): void {
    event.stopPropagation();
    this.showMoreCats = !this.showMoreCats;
  }

  toggleFilterPanel(event: MouseEvent): void {
    event.stopPropagation();
    this.showFilterPanel = !this.showFilterPanel;
  }

  toggleSeries(seriesId: number): void {
    this.selectedSeriesId = this.selectedSeriesId === seriesId ? null : seriesId;
    this.applyFilters();
  }

  private _indexSeries(entries: BlogEntryDto[]): void {
    this.partNumbers = new Map();
    const counts = new Map<number, number>();
    const chips = new Map<number, { id: number; title: string; count: number }>();
    [...this.allEntries]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || a.id - b.id)
      .forEach(e => {
        if (e.series_id == null) return;
        const number = (counts.get(e.series_id) ?? 0) + 1;
        counts.set(e.series_id, number);
        this.partNumbers.set(e.id, number);
      });
    entries.forEach(e => {
      if (e.series_id == null) return;
      const chip = chips.get(e.series_id) ?? { id: e.series_id, title: e.series_title ?? '', count: 0 };
      chip.count++;
      chips.set(e.series_id, chip);
    });
    this.seriesChips = Array.from(chips.values());
  }

  // ── Standard filters ─────────────────────────────────────────────
  get tagFilterOptions(): DropdownOption[] {
    return [
      { value: '', label: this._transloco.translate('blog.filters.allTags') },
      ...this.availableTags.map(tag => ({
        value: tag.label,
        label: tag.label,
      })),
    ];
  }

  get sortFilterOptions(): DropdownOption[] {
    return [
      {
        value: 'newest',
        label: this._transloco.translate('blog.filters.newestFirst'),
      },
      {
        value: 'oldest',
        label: this._transloco.translate('blog.filters.oldestFirst'),
      },
    ];
  }

  onTagChange(value: string | number): void {
    this.selectedTag = String(value);
    this.applyFilters();
  }

  onSortChange(value: string | number): void {
    this.sortOrder = value as SortOrder;
    this.applyFilters();
  }

  onSearchInput(event: Event): void {
    this.searchQuery = (event.target as HTMLInputElement).value;
    this.applyFilters();
  }

  // ── Core filter logic ────────────────────────────────────────────
  applyFilters(): void {
    let entries: BlogEntryDto[];

    if (this.isPersonalTab) {
      // A story someone else wrote about a car the viewer has no tab for still has to be listed somewhere.
      entries = this.allEntries.filter(
        e => e.category === 'PERSONAL' || (!e.is_author && !this.cars.some(c => c.id === e.car_id)),
      );
    } else {
      entries = this.allEntries.filter(
        e => e.category === 'VEHICLE' && e.car_id === this.activeCarId,
      );
      this._indexSeries(entries);
      if (this.selectedSeriesId !== null) {
        entries = entries.filter(e => e.series_id === this.selectedSeriesId);
      }
      if (this.selectedVehicleCat !== 'all') {
        entries = entries.filter(
          e => e.vehicle_category === this.selectedVehicleCat,
        );
      }
    }

    const tagMap = new Map<string, BlogTagDto>();
    entries.forEach(e => e.tags.forEach(t => tagMap.set(t.label, t)));
    this.availableTags = Array.from(tagMap.values());

    if (this.selectedTag) {
      entries = entries.filter(e =>
        e.tags.some(t => t.label === this.selectedTag),
      );
    }

    if (this.searchQuery.trim()) {
      const q = this.searchQuery.toLowerCase();
      entries = entries.filter(
        e =>
          e.title.toLowerCase().includes(q) ||
          e.content.toLowerCase().includes(q),
      );
    }

    // A series is a story: it reads from its beginning, whatever the general order.
    const newestFirst = this.sortOrder === 'newest' && this.selectedSeriesId === null;
    entries = [...entries].sort((a, b) => {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime() || b.id - a.id;
      return newestFirst ? diff : -diff;
    });

    this.pinnedEntries = this.isPersonalTab
      ? entries.filter(e => e.is_pinned)
      : [];
    // Pinned entries have their own section above.
    this.filteredEntries = this.isPersonalTab ? entries.filter(e => !e.is_pinned) : entries;
  }

  @HostListener('document:click')
  closeMenus(): void {
    this.showMoreCats = false;
    this.showFilterPanel = false;
  }

  navigateToNewEntry(category: 'PERSONAL' | 'VEHICLE', carId?: number): void {
    const extras =
      category === 'VEHICLE' && carId != null
        ? { queryParams: { category, carId } }
        : { queryParams: { category } };
    void this.navCtrl.navigateForward(['/main/blog/new'], {
      ...extras,
      animated: false,
    });
  }

  newEntryFromCarTab(): void {
    // `scopedCarId` first: it's set even for a shared car, which `activeCarId`
    // can't resolve (no tab of its own) — without it the new-entry form would
    // open with `carId=undefined` and no vehicle pre-selected.
    const carId = this.scopedCarId ?? this.activeCarId ?? undefined;
    void this.navCtrl.navigateForward(['/main/blog/new'], {
      queryParams: { category: 'VEHICLE', carId, seriesId: this.selectedSeriesId ?? undefined },
      animated: false,
    });
  }

  // ── Entry actions ────────────────────────────────────────────────
  viewEntry(entry: BlogEntryDto): void {
    void this.navCtrl.navigateForward(`/main/blog/${entry.id}`, {
      animated: false,
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────
  vehicleCategoryIcon(cat: VehicleEntryCategory | null | undefined): string {
    const map: Record<VehicleEntryCategory, string> = {
      REPAIR: 'construct-outline',
      SERVICE_VISIT: 'construct-outline',
      TRIP: 'map-outline',
      FUEL: 'water-outline',
      UPGRADE: 'flash-outline',
      INSPECTION: 'shield-checkmark-outline',
      BREAKDOWN: 'alert-circle-outline',
      OTHER: 'car-outline',
    };
    return cat ? map[cat] : 'car-outline';
  }

  get extraVehicleCats(): { value: VehicleEntryCategory; label: string }[] {
    return this.VEHICLE_ENTRY_CATEGORIES.filter(
      c => !this.VEHICLE_CATEGORY_CHIPS_PRIMARY.includes(c.value),
    );
  }
}
