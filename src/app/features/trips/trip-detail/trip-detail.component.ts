import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, OnInit, signal, TemplateRef, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  IonContent,
  IonFab,
  IonFabButton,
  IonIcon,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSkeletonText,
  NavController,
  ToastController,
  ViewDidLeave,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  addOutline,
  alertCircleOutline,
  arrowBackOutline,
  bedOutline,
  bagHandleOutline,
  bookOutline,
  imagesOutline,
  cameraOutline,
  carOutline,
  linkOutline,
  createOutline,
  ellipsisHorizontalCircleOutline,
  flagOutline,
  heart,
  heartOutline,
  informationCircleOutline,
  mapOutline,
  refreshOutline,
  shareOutline,
  restaurantOutline,
  sparklesOutline,
  star,
  starOutline,
  ticketOutline,
  trailSignOutline,
  trashOutline,
  walletOutline,
  speedometerOutline,
  timeOutline,
  triangleOutline,
  warningOutline,
  eyeOffOutline,
} from 'ionicons/icons';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BLOG_ROUTES } from '@hau/features/blog';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { CountryFlagComponent } from '@hau/shared/component/country-flag/country-flag.component';
import { intlLocale } from '@hau/shared/utils/locale.util';
import { DeviceContextService } from '@hau/core/device/device-context.service';
import { OutboxItem } from '@hau/core/offline/outbox.store';
import { ActionListRowComponent, ListRowAction } from '@hau/shared/component/action-list-row/action-list-row.component';
import { AdminBarPoint, BarChartComponent } from '@hau/shared/component/charts/bar-chart.component';
import { AdminHBarItem, HBarListComponent } from '@hau/shared/component/charts/hbar-list.component';
import { CarService } from '@hau/autogenapi/services';
import { SegmentedControlComponent, SegmentedOption } from '@hau/shared/component/segmented-control/segmented-control.component';
import { SwipeTabsDirective } from '@hau/shared/directive/swipe-tabs.directive';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { FabActionService } from '@hau/core/fab-action.service';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { TripFormComponent } from '../trip-form/trip-form.component';
import { TripExpensePanelComponent } from '../trip-expense-panel/trip-expense-panel.component';
import { TripStoryPanelComponent } from '../trip-story-panel/trip-story-panel.component';
import { TripMomentPanelComponent } from '../trip-moment-panel/trip-moment-panel.component';
import { TripViewPanelComponent } from '../trip-view-panel/trip-view-panel.component';
import { TRIP_CATEGORY_CONFIG, tripCategoryConfig } from '../trip-categories.config';
import { TripSharePhotosPanelComponent } from '../trip-share-photos-panel/trip-share-photos-panel.component';
import { toSharePhotos } from '../trip-share-photos-panel/trip-share-photos.util';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import { Trip, TripExpense, TripExpenseCategory, TripMoment, TripPhoto } from '../trips.model';
import { TripDraftRestore, TripDraftService } from '../trip-draft.service';
import { TripsService } from '../trips.service';
import { TripRemovalService } from '../trip-removal.service';
import { BlogEntryItemComponent } from '@hau/features/blog/blog-entry-item/blog-entry-item.component';
import { JournalApiService } from '@hau/features/blog/data/journal-api.service';
import { BlogEntryDto } from '@hau/autogenapi/models';
import { TripOutboxService } from '../trip-outbox.service';
import { TripOutboxActionsService } from '../trip-outbox-actions.service';
import { TripDiarySettingService } from '../trip-diary-setting.service';
import { tripLivePath, tripSharePath, tripsListPath } from '../trips.routes.const';
import {
  budgetPercent,
  carOdometer,
  compareWithinDay,
  formatAltitude,
  formatMoney,
  formatSpeed,
  formatTripDateRange,
  formatTripDay,
  formatTripTime,
  isoDay,
  isTripOngoing,
  suggestEndMileage,
  todayIsoDay,
  toNumberOrNull,
} from '../trips.util';
import { OfflineStore } from '@hau/core/offline/offline-store.service';
import { ImageFallbackDirective } from '@hau/shared/directive/image-fallback.directive';

const MAX_CHART_DAYS = 31;
const DAY_MS = 86_400_000;

type TripTab = 'expenses' | 'diary';

/** Categories after which we gently offer to write a memory. */
const NUDGE_CATEGORIES: readonly TripExpenseCategory[] = ['ACCOMMODATION', 'FOOD', 'ACTIVITIES'];
const NUDGE_MIN_GAP_MS = 30 * 60_000;
const NUDGE_VARIANTS = 3;
const FINISH_SHEET_BREAKPOINTS = [0, 0.7, 1];

interface ExpenseRowVm {
  /** Epoch ms, for ordering inside a day. */
  at: number;
  timeKnown: boolean;
  expense: TripExpense;
  icon: string;
  colorVar: string;
  tintVar: string;
  amount: string;
  /** "≈ 120 RON" — only for foreign-currency expenses that have a converted amount. */
  converted: string | null;
  unconverted: boolean;
  meta: string;
  /** Vignette linked to a tolls expense: country code + formatted last valid day. */
  vignette: { country: string; until: string } | null;
  /** Memories linked to this expense (empty when the diary is off). */
  memories: TripMoment[];
  /** Photos of those memories. */
  photoCount: number;
  /** Swipe / inline action label: "Add memory" or "Memory". */
  memoryLabel: string;
  /** Swipe / inline action icon: filled heart when a memory exists, outline otherwise. */
  memoryIcon: string;
  /** Linked to an Istoric record / vignette document and the user has no car access: cannot be edited or deleted. */
  locked: boolean;
}

/** One memory card of the Diary tab. */
interface MemoryCardVm {
  at: number;
  timeKnown: boolean;
  moment: TripMoment;
  meta: string;
  /** 1..5 flags: filled or not; empty when the memory has no rating. */
  stars: boolean[];
  /** Up to 3 thumbnails. */
  thumbs: TripPhoto[];
  photoCount: number;
  linked: {
    expense: TripExpense;
    icon: string;
    colorVar: string;
    tintVar: string;
    amount: string;
  } | null;
}

interface DayGroupVm {
  day: string;
  label: string;
  /** Sum of the day's expenses. */
  total: string | null;
  rows: ExpenseRowVm[];
}

interface MemoryDayVm {
  day: string;
  label: string;
  cards: MemoryCardVm[];
}

interface DonutSegmentVm {
  colorVar: string;
  /** stroke-dasharray for a circle with circumference 100 */
  dash: string;
  offset: number;
}

interface StatVm {
  labelKey: string;
  value: string;
}

function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function dateToDay(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function diffDays(from: string, to: string): number {
  return Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / DAY_MS);
}

/** Local calendar day of an expense timestamp. */
function expenseDay(spentAt: string): string {
  return dateToDay(new Date(spentAt));
}

function formatAmount(amount: number, currency: string): string {
  return `${Number(amount).toLocaleString(intlLocale(), { maximumFractionDigits: 2 })} ${currency}`;
}

@Component({
  selector: 'app-trip-detail',
  templateUrl: 'trip-detail.component.html',
  styleUrls: ['./trip-detail.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ImageFallbackDirective,
    NgTemplateOutlet,
    IonContent,
    IonFab,
    IonFabButton,
    IonIcon,
    IonModal,
    IonRefresher,
    IonRefresherContent,
    IonSkeletonText,
    ReactiveFormsModule,
    ActionListRowComponent,
    CountryFlagComponent,
    BarChartComponent,
    FormFieldComponent,
    HBarListComponent,
    SegmentedControlComponent,
    SwipeTabsDirective,
    TripFormComponent,
    TripExpensePanelComponent,
    TripMomentPanelComponent,
    TripViewPanelComponent,
    TripStoryPanelComponent,
    TripSharePhotosPanelComponent,
    BlogEntryItemComponent,
    TranslocoPipe,
  ],
})
export class TripDetailComponent implements OnInit, ViewWillEnter, ViewDidLeave {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _removal = inject(TripRemovalService);
  private readonly _journalApi = inject(JournalApiService);
  private readonly _offline = inject(OfflineStore);
  private readonly _outbox = inject(TripOutboxService);
  private readonly _outboxActions = inject(TripOutboxActionsService);
  private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _photoViewer = inject(PhotoViewerService);
  private readonly _route = inject(ActivatedRoute);
  private readonly _router = inject(Router);
  private readonly _navCtrl = inject(NavController);
  private readonly _alertCtrl = inject(AlertController);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _tripsService = inject(TripsService);
  private readonly _carService = inject(CarService);
  private readonly _diary = inject(TripDiarySettingService);
  private readonly _drafts = inject(TripDraftService);
  readonly device = inject(DeviceContextService);
  protected readonly InputType = InputType;
  protected readonly finishBreakpoints = FINISH_SHEET_BREAKPOINTS;

  carId = 0;
  tripId = 0;

  readonly trip = signal<Trip | null>(null);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly tripFormOpen = signal(false);
  readonly expensePanelOpen = signal(false);
  readonly editingExpense = signal<TripExpense | null>(null);
  readonly momentPanelOpen = signal(false);
  readonly storyPanelOpen = signal(false);
  readonly sharePhotosOpen = signal(false);
  /** Read-only view of a tapped memory card (the pencil switches to the edit panel). */
  readonly viewingMomentId = signal<number | null>(null);
  readonly viewedMoment = computed(() => {
    const id = this.viewingMomentId();
    return id == null ? null : ((this.trip()?.moments ?? []).find(m => m.id === id) ?? null);
  });
  readonly finishOpen = signal(false);
  readonly finishing = signal(false);
  readonly editingMoment = signal<TripMoment | null>(null);
  /** Expense a NEW memory is linked to (add mode only). */
  readonly memoryExpense = signal<TripExpense | null>(null);
  /** Form state rescued after a page reload; handed to the panel that is reopened with it. */
  readonly expenseRestore = signal<TripDraftRestore | null>(null);
  readonly momentRestore = signal<TripDraftRestore | null>(null);
  /** Set on entering the view: the next successful load looks for a draft to reopen. */
  private _checkDraft = false;
  /** `null` = every category. */
  readonly filter = signal<TripExpenseCategory | null>(null);
  /** Memory photos of the trip, loaded once per page load. */
  readonly photos = signal<TripPhoto[]>([]);
  private readonly _photosByContext = computed(() => {
    const map = new Map<string, TripPhoto[]>();
    for (const p of this.photos()) {
      const key = `${p.context_type}:${p.context_id}`;
      (map.get(key) ?? map.set(key, []).get(key)!).push(p);
    }
    return map;
  });

  /** Memory photos per linked expense id. */
  private readonly _photoCountByExpense = computed(() => {
    const map = new Map<number, number>();
    for (const p of this.photos()) {
      if (p.expense_id != null) map.set(p.expense_id, (map.get(p.expense_id) ?? 0) + 1);
    }
    return map;
  });

  /** Tab asked for by the URL (`?tab=diary`). */
  private readonly _requestedTab = signal<TripTab>('expenses');
  readonly diaryOn = computed(() => this._diary.enabled());
  /** False for someone the trip was shared with who cannot open the car: no Istoric, no vignette documents, no trip delete. */
  readonly carAccess = computed(() => this.trip()?.car_access !== false);
  /** The share button: the creator / car owner (invite) or a shared user (see the list, leave). */
  readonly showShare = computed(() => {
    const t = this.trip();
    return !!t && (!!t.can_share || t.access === 'shared');
  });
  /** The diary tab only exists while the diary is switched on. */
  readonly tab = computed<TripTab>(() => (this.diaryOn() ? this._requestedTab() : 'expenses'));

  private readonly _content = viewChild(IonContent);
  private readonly _fab = viewChild<ElementRef<HTMLElement>>('fab');
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _fabAction = inject(FabActionService);
  private readonly _navHistory = inject(NavigationHistoryService);
  /** `?addExpense=1` seen and not handled yet. */
  private _addExpenseRequested = false;
  /** The draft-restore attempt of this view entry is over (a restored draft wins over `addExpense`). */
  private _draftChecked = false;
  /** Expenses | Diary switch, projected into the shell header (end slot) while this page is the active view. */
  private readonly _headerActionsTpl = viewChild<TemplateRef<unknown>>('headerActionsTpl');
  private readonly _viewActive = signal(false);
  readonly tabOptions = computed<SegmentedOption[]>(() => [
    { value: 'expenses', label: this._transloco.translate('trips.detail.tabs.expenses'), icon: 'wallet-outline' },
    { value: 'diary', label: this._transloco.translate('trips.detail.tabs.diary'), icon: 'heart-outline' },
  ]);
  private _nudgeToast: HTMLIonToastElement | null = null;
  private readonly _nudgeMemory = new Map<number, number>();

  readonly finishForm = new FormGroup({
    end_date: new FormControl<string>(todayIsoDay(), { nonNullable: true, validators: [Validators.required, this._notBeforeStart()] }),
    end_mileage: new FormControl<number | null>(null, [Validators.min(0), this._kmNotBeforeStart()]),
  });
  readonly finishFailed = signal(false);
  readonly finishDateErrors = { endBeforeStart: 'trips.form.errors.endDateBeforeStart' };
  readonly finishKmErrors = { endBeforeStart: 'trips.form.errors.endKmBeforeStart' };

  readonly finished = computed(() => !!this.trip()?.finished_at);
  readonly ongoing = computed(() => {
    const t = this.trip();
    return !!t && !t.finished_at && isTripOngoing(t);
  });
  /** The planned end date has passed but the trip was never finished. */
  readonly finishReminder = computed(() => {
    const t = this.trip();
    return !!t && !t.finished_at && !!t.end_date && todayIsoDay() > isoDay(t.end_date);
  });
  readonly dateRange = computed(() => {
    const t = this.trip();
    return t ? formatTripDateRange(t) : '';
  });
  readonly finishedOn = computed(() => formatTripDay(this.trip()?.finished_at));
  readonly total = computed(() => {
    const t = this.trip();
    return t ? formatMoney(t.summary?.total ?? 0, t.currency) : '';
  });
  readonly hasExpenses = computed(() => (this.trip()?.expenses?.length ?? 0) > 0);
  readonly hasMoments = computed(() => (this.trip()?.moments?.length ?? 0) > 0);
  /** Mirror of the backend gate for the story: >= 3 expenses + memories, or one memory with >= 40 characters. */
  readonly storyReady = computed(() => {
    const t = this.trip();
    if (!t) return false;
    const count = (t.expenses?.length ?? 0) + (t.moments?.length ?? 0);
    return count >= 3 || (t.moments ?? []).some(m => (m.text ?? '').trim().length >= 40);
  });
  private readonly _storyEntryId = computed(() => {
    const t = this.trip();
    return t && t.journal_entry_state !== 'unpublished' ? (t.journal_entry_id ?? null) : null;
  });
  readonly storyEntry = signal<BlogEntryDto | null>(null);
  /** Re-reads the article when the page is entered again (it may have been edited). */
  private readonly _storyRefresh = signal(0);
  private readonly _storyEffect = effect(() => {
    const id = this._storyEntryId();
    this._storyRefresh();
    untracked(() => this._loadStoryEntry(id));
  });
  /** Created on the phone, not (completely) on the server yet. Never part of the totals or charts. */
  private readonly _unsent = computed(() => {
    const id = this.trip()?.id;
    return this._outbox
      .mine()
      .filter(i => i.tripId === id)
      .map(item => ({
        item,
        title: this._outboxActions.title(item),
        reason: this._outboxActions.reason(item),
        icon: item.state === 'pending' ? 'time-outline' : 'alert-circle-outline',
        badgeKey: item.state === 'pending' ? 'offline.outbox.waiting' : 'offline.outbox.failed',
      }));
  });
  readonly unsentExpenses = computed(() => this._unsent().filter(u => u.item.kind === 'expense'));
  readonly unsentMoments = computed(() => this._unsent().filter(u => u.item.kind === 'moment'));
  /** Expenses the server does not have yet, so the totals miss them. */
  readonly totalsIncomplete = computed(() => this.unsentExpenses().some(u => u.item.serverId === undefined));
  /** Something of this trip was sent: reload as soon as nothing covers the page. */
  private readonly _sentSinceLoad = signal(false);
  readonly unconvertedCount = computed(() => this.trip()?.summary?.unconverted_count ?? 0);
  /** A panel / sheet covers the page, so the FABs step aside. */
  readonly overlayOpen = computed(
    () =>
      this.expensePanelOpen() ||
      this.momentPanelOpen() ||
      this.viewingMomentId() !== null ||
      this.storyPanelOpen() ||
      this.sharePhotosOpen() ||
      this.tripFormOpen() ||
      this.finishOpen(),
  );

  /** Day count of the trip: start..end, or start..today / finish day / last expense when it has no end date. Min 1. */
  readonly dayCount = computed(() => {
    const t = this.trip();
    if (!t) return 1;
    const start = isoDay(t.start_date);
    const end = this._effectiveEnd(t);
    return Math.max(1, diffDays(start, end) + 1);
  });

  readonly distanceKm = computed(() => {
    const t = this.trip();
    if (!t || t.start_mileage == null || t.end_mileage == null) return null;
    const d = t.end_mileage - t.start_mileage;
    return d > 0 ? d : null;
  });

  /** Distinct countries seen in the trip's expenses and memories. */
  readonly countryCount = computed(() => {
    const t = this.trip();
    const set = new Set<string>();
    for (const e of t?.expenses ?? []) if (e.country_code) set.add(e.country_code.toUpperCase());
    for (const m of t?.moments ?? []) if (m.country_code) set.add(m.country_code.toUpperCase());
    return set.size;
  });

  readonly stats = computed<StatVm[]>(() => {
    const t = this.trip();
    if (!t) return [];
    const total = t.summary?.total ?? 0;
    const days = this.dayCount();
    const list: StatVm[] = [
      { labelKey: 'trips.detail.stats.expenses', value: String(t.summary?.expense_count ?? 0) },
      { labelKey: 'trips.detail.stats.days', value: String(days) },
      { labelKey: 'trips.detail.stats.perDay', value: formatMoney(total / days, t.currency) },
    ];
    const km = this.distanceKm();
    if (km) {
      list.push({
        labelKey: 'trips.detail.stats.perKm',
        value: `${(total / km).toLocaleString(intlLocale(), { maximumFractionDigits: 2 })} ${t.currency}`,
      });
      list.push({
        labelKey: 'trips.detail.stats.distance',
        value: `${km.toLocaleString(intlLocale(), { maximumFractionDigits: 0 })} km`,
      });
    }
    // Wrap-up of a finished trip also counts the countries.
    if (t.finished_at && this.countryCount() > 0) {
      list.push({ labelKey: 'trips.detail.stats.countries', value: String(this.countryCount()) });
    }
    return list;
  });

  readonly budget = computed(() => {
    const t = this.trip();
    if (!t || !t.budget || t.budget <= 0) return null;
    const total = t.summary?.total ?? 0;
    const pct = budgetPercent(t) ?? 0;
    const remaining = t.budget - total;
    return {
      percent: pct,
      barPercent: Math.min(100, pct),
      state: pct > 100 ? 'over' : pct > 90 ? 'warn' : 'ok',
      spent: formatMoney(total, t.currency),
      budget: formatMoney(t.budget, t.currency),
      remaining: formatMoney(Math.abs(remaining), t.currency),
      isOver: remaining < 0,
    };
  });

  private readonly _categories = computed(() =>
    [...(this.trip()?.summary?.by_category ?? [])].filter(c => c.total > 0).sort((a, b) => b.total - a.total),
  );

  readonly donut = computed<DonutSegmentVm[]>(() => {
    const cats = this._categories();
    const sum = cats.reduce((s, c) => s + c.total, 0);
    if (sum <= 0) return [];
    let acc = 0;
    return cats.map(c => {
      const pct = (c.total / sum) * 100;
      const seg = {
        colorVar: tripCategoryConfig(c.category).colorVar,
        dash: `${Math.max(0, pct - 0.6)} ${100 - Math.max(0, pct - 0.6)}`,
        offset: 25 - acc,
      };
      acc += pct;
      return seg;
    });
  });

  readonly categoryItems = computed<AdminHBarItem[]>(() => {
    const t = this.trip();
    if (!t) return [];
    const sum = this._categories().reduce((s, c) => s + c.total, 0);
    return this._categories().map(c => {
      const cfg = tripCategoryConfig(c.category);
      const pct = sum > 0 ? Math.round((c.total / sum) * 100) : 0;
      return {
        label: this._transloco.translate(cfg.labelKey),
        value: c.total,
        color: cfg.colorVar,
        icon: cfg.icon,
        display: `${formatMoney(c.total, t.currency)} · ${pct}%`,
      };
    });
  });

  /** Continuous per-day series (missing days = 0), capped to the last 31 days. */
  readonly dayPoints = computed<AdminBarPoint[]>(() => {
    const t = this.trip();
    if (!t?.summary) return [];
    const byDay = new Map(t.summary.by_day.map(d => [isoDay(d.date), d.total]));
    const days = [...byDay.keys()].sort();
    const start = [isoDay(t.start_date), days[0]].filter(Boolean).sort()[0];
    const end = [this._effectiveEnd(t), days[days.length - 1]].filter(Boolean).sort().reverse()[0];
    if (!start || !end) return [];
    const count = diffDays(start, end) + 1;
    const first = Math.max(0, count - MAX_CHART_DAYS);
    const points: AdminBarPoint[] = [];
    for (let i = first; i < count; i++) {
      const d = dayToDate(start);
      d.setDate(d.getDate() + i);
      const key = dateToDay(d);
      const value = byDay.get(key) ?? 0;
      const label = d.toLocaleDateString(intlLocale(), { day: 'numeric', month: 'short' });
      points.push({ label, value, tooltip: `${label}: ${formatMoney(value, t.currency)}` });
    }
    return points;
  });

  readonly chartFormatMax = (v: number): string => formatMoney(v, this.trip()?.currency ?? '');

  /** Categories present in the trip's expenses, for the filter chips. */
  readonly filterChips = computed(() => {
    const present = new Set((this.trip()?.expenses ?? []).map(e => e.category));
    return TRIP_CATEGORY_CONFIG.filter(c => present.has(c.value));
  });

  /** The chip row is worth showing when there is more than one category to filter between. */
  readonly showChips = computed(() => this.filterChips().length > 1);

  /** Memories linked to an expense, by expense id. */
  private readonly _memoriesByExpense = computed(() => {
    const map = new Map<number, TripMoment[]>();
    for (const m of this.trip()?.moments ?? []) {
      if (m.expense_id == null) continue;
      (map.get(m.expense_id) ?? map.set(m.expense_id, []).get(m.expense_id)!).push(m);
    }
    return map;
  });

  /** Expenses grouped by local calendar day (newest first), newest first inside a day. */
  readonly groups = computed<DayGroupVm[]>(() => {
    const t = this.trip();
    if (!t) return [];
    const f = this.filter();
    const map = new Map<string, { expenses: TripExpense[]; rows: ExpenseRowVm[] }>();
    for (const e of t.expenses ?? []) {
      if (f && e.category !== f) continue;
      const day = expenseDay(e.spent_at);
      const b = map.get(day) ?? map.set(day, { expenses: [], rows: [] }).get(day)!;
      b.expenses.push(e);
      b.rows.push(this._toRow(e, t));
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, { expenses, rows }]) => ({
        day,
        label: dayToDate(day).toLocaleDateString(intlLocale(), { weekday: 'short', day: 'numeric', month: 'short' }),
        total: formatMoney(
          expenses.reduce((s, e) => s + (e.amount_trip ?? (e.currency === t.currency ? e.amount : 0)), 0),
          t.currency,
        ),
        rows: rows.sort(compareWithinDay),
      }));
  });

  /** Diary: memories grouped by day, newest day (and newest memory) first. */
  readonly diaryDays = computed<MemoryDayVm[]>(() => {
    const t = this.trip();
    if (!t) return [];
    const map = new Map<string, MemoryCardVm[]>();
    for (const m of t.moments ?? []) {
      const day = expenseDay(m.happened_at);
      (map.get(day) ?? map.set(day, []).get(day)!).push(this._toMemoryCard(m, t));
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([day, cards]) => ({
        day,
        label: dayToDate(day).toLocaleDateString(intlLocale(), { weekday: 'short', day: 'numeric', month: 'short' }),
        cards: cards.sort(compareWithinDay),
      }));
  });

  constructor() {
    // Header end slot (tabs when the diary is on, + / edit / delete from 1024px) exists only while the view is active.
    effect(() => {
      const tpl = this._headerActionsTpl();
      if (this._viewActive() && tpl) this._headerActions.set(tpl, { stretch: this.diaryOn() });
    });
    // Shell "+": same action as the page FAB, following the tab.
    effect(() => {
      if (!this._viewActive() || !this.trip()) return;
      const diary = this.tab() === 'diary';
      this._fabAction.set({
        run: () => (diary ? this.openAddMemory() : this.openAddExpense()),
        ariaLabelKey: diary ? 'trips.detail.addMemory' : 'trips.detail.addExpense',
      });
    });
    effect(() => {
      if (!this._sentSinceLoad() || !this._viewActive() || this.overlayOpen()) return;
      untracked(() => {
        this._sentSinceLoad.set(false);
        this.load();
      });
    });
    addIcons({ eyeOffOutline,
      timeOutline,
      imagesOutline,
      bookOutline,
      shareOutline,
      add,
      addOutline,
      alertCircleOutline,
      arrowBackOutline,
      bedOutline,
      bagHandleOutline,
      cameraOutline,
      carOutline,
      linkOutline,
      createOutline,
      ellipsisHorizontalCircleOutline,
      flagOutline,
      heart,
      heartOutline,
      informationCircleOutline,
      mapOutline,
      refreshOutline,
      restaurantOutline,
      sparklesOutline,
      speedometerOutline,
      star,
      starOutline,
      ticketOutline,
      trailSignOutline,
      triangleOutline,
      trashOutline,
      walletOutline,
      warningOutline,
    });
  }

  openUnsent(item: OutboxItem): void {
    void this._outboxActions.open(item);
  }

  ngOnInit(): void {
    this._outbox.sent$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(tripId => {
      if (tripId === this.tripId) this._sentSinceLoad.set(true);
    });
    // Signal back while saved data is shown. Not under an open form or sheet.
    this._offline.reload$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => {
      if (this._viewActive() && !this.overlayOpen()) this.load();
    });
    // Missing on the root route `/main/trips/:tripId` (shared trips): taken from the trip once loaded.
    this.carId = Number(this._route.snapshot.paramMap.get('id')) || 0;
    this.tripId = this._readTripId();
    this._route.queryParamMap.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(q => {
      this._requestedTab.set(q.get('tab') === 'diary' ? 'diary' : 'expenses');
      if (q.get('addExpense') === '1') {
        this._addExpenseRequested = true;
        // Already on screen with a loaded trip; otherwise `load()` handles it.
        if (this._viewActive() && this._draftChecked) this._openRequestedExpense();
      }
    });
  }

  ionViewWillEnter(): void {
    this._viewActive.set(true);
    // A cached page can be re-entered for another trip; re-read the param.
    this.tripId = this._readTripId();
    this._checkDraft = true;
    this._draftChecked = false;
    this._storyRefresh.update(v => v + 1);
    // Read it here too: on an in-app navigation the param subscription alone misses it (shell "+").
    if (this._router.parseUrl(this._router.url).queryParamMap.get('addExpense') === '1') this._addExpenseRequested = true;
    this.load();
  }

  ionViewWillLeave(): void {
    this._viewActive.set(false);
    this._addExpenseRequested = false;
    this._headerActions.clear();
    this._fabAction.clear();
  }

  ionViewDidLeave(): void {
    void this._nudgeToast?.dismiss();
  }

  /** The `:tripId` route param, or 0 when it is missing / not a positive integer. */
  private _readTripId(): number {
    const n = Number(this._route.snapshot.paramMap.get('tripId'));
    return Number.isInteger(n) && n > 0 ? n : 0;
  }

  load(done?: () => void): void {
    // Never call the API with an invalid id (`/trip/NaN`): show the normal not-found / error state.
    if (!this.tripId) {
      this.trip.set(null);
      this.loadFailed.set(true);
      this.loading.set(false);
      done?.();
      return;
    }
    this._tripsService.getTrip(this.tripId).subscribe({
      next: trip => {
        this.trip.set(trip);
        if (!this.carId) this.carId = trip.car_id;
        // A filter on a category that no longer exists would show an empty list.
        const f = this.filter();
        if (f && !(trip.expenses ?? []).some(e => e.category === f)) this.filter.set(null);
        this.loadFailed.set(false);
        this.loading.set(false);
        done?.();
        this._loadPhotos();
        if (this._checkDraft) {
          this._checkDraft = false;
          void this._restoreDraft(trip).finally(() => {
            this._draftChecked = true;
            this._openRequestedExpense();
          });
        } else if (this._draftChecked) {
          this._openRequestedExpense();
        }
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
        done?.();
      },
    });
  }

  /** Opens the add-expense panel once for `?addExpense=1` and drops the param, so refresh / Back don't reopen it. */
  private _openRequestedExpense(): void {
    if (!this._addExpenseRequested || !this._viewActive() || !this.trip()) return;
    this._addExpenseRequested = false;
    // A restored draft (or anything already open) wins.
    if (!this.overlayOpen()) this.openAddExpense();
    void this._router.navigate([], {
      relativeTo: this._route,
      queryParams: { addExpense: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Reopens the expense / memory form that was open when the page reloaded (see `TripDraftService`). */
  private async _restoreDraft(trip: Trip): Promise<void> {
    if (this.expensePanelOpen() || this.momentPanelOpen()) return;
    const restore = await this._drafts.load(trip.id);
    if (!restore) {
      this._drafts.clear(trip.id); // too old / unreadable: drop what is left
      return;
    }
    // Something may have been opened by hand while the files were loading.
    if (this.expensePanelOpen() || this.momentPanelOpen() || this.trip()?.id !== trip.id) return;
    const { draft } = restore;
    const expense = draft.expenseId === null ? null : ((trip.expenses ?? []).find(e => e.id === draft.expenseId) ?? null);
    if (draft.kind === 'expense') {
      if (draft.expenseId !== null && !expense) return this._drafts.clear(trip.id);
      this.editingExpense.set(expense);
      this.expenseRestore.set(restore);
      this.expensePanelOpen.set(true);
      return;
    }
    const moment = draft.momentId === null ? null : ((trip.moments ?? []).find(m => m.id === draft.momentId) ?? null);
    if (!this.diaryOn() || (draft.momentId !== null && !moment) || (draft.momentId === null && draft.expenseId !== null && !expense)) {
      return this._drafts.clear(trip.id);
    }
    this.editingMoment.set(moment);
    this.memoryExpense.set(moment ? null : expense);
    this.momentRestore.set(restore);
    this.momentPanelOpen.set(true);
  }

  onRefresh(event: CustomEvent): void {
    this.load(() => (event.target as HTMLIonRefresherElement).complete());
  }

  /** Live screen (position, speed, altitude, "Save moment") with this trip preselected. */
  openLive(): void {
    const t = this.trip();
    if (t) void this._navCtrl.navigateForward(tripLivePath(), { queryParams: { tripId: t.id } });
  }

  protected readonly formatAltitude = formatAltitude;
  protected readonly formatSpeed = formatSpeed;

  openShare(): void {
    const t = this.trip();
    if (t) void this._navCtrl.navigateForward(tripSharePath(t.id));
  }

  setFilter(category: TripExpenseCategory | null): void {
    this.filter.set(category);
  }

  // ─── Tabs ──────────────────────────────────────────────────────────────────
  /** The selected tab lives in the URL (`?tab=diary`) so back navigation keeps it. */
  setTab(tab: string | number | null | undefined): void {
    const next: TripTab = tab === 'diary' ? 'diary' : 'expenses';
    if (next === this.tab()) return;
    this._requestedTab.set(next);
    // Both tabs share one scroller: without this the new tab opens at the other one's scroll position.
    void this._content()?.scrollToTop(0);
    void this._router.navigate([], {
      relativeTo: this._route,
      queryParams: { tab: next === 'diary' ? 'diary' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }


  /** Photos only decorate the rows, so a failure just leaves them off. */
  private _loadPhotos(): void {
    this._tripsService.getTripPhotos(this.tripId).subscribe({
      next: list => this.photos.set(list),
      error: () => this.photos.set([]),
    });
  }

  // ─── Finish / reopen ───────────────────────────────────────────────────────
  openFinish(): void {
    const t = this.trip();
    if (!t) return;
    const today = todayIsoDay();
    const planned = t.end_date ? isoDay(t.end_date) : '';
    this.finishForm.reset({
      end_date: planned && planned <= today ? planned : today,
      end_mileage: t.end_mileage,
    });
    this.finishFailed.set(false);
    if (t.end_mileage == null) {
      const km = this.finishForm.controls.end_mileage;
      km.setValue(suggestEndMileage(t, null));
      if (this.carAccess()) {
        // Fetched, not read from the store: the report also opens without the car page (bottom bar, all trips).
        this._carService
          .carControllerGetCar({ id: String(t.car_id) })
          .pipe(takeUntilDestroyed(this._destroyRef))
          .subscribe({
            next: car => {
              if (this.finishOpen() && km.pristine) km.setValue(suggestEndMileage(t, carOdometer(car)));
            },
            error: () => undefined, // keep the refuel's reading
          });
      }
    }
    this.finishOpen.set(true);
  }

  closeFinish(): void {
    this.finishOpen.set(false);
  }

  submitFinish(host: HTMLElement): void {
    if (!revealInvalidFields(this.finishForm, host) || this.finishing()) return;
    const v = this.finishForm.getRawValue();
    this.finishing.set(true);
    this.finishFailed.set(false);
    this._tripsService
      .finishTrip(this.tripId, { end_date: v.end_date, end_mileage: toNumberOrNull(v.end_mileage) })
      .subscribe({
        next: () => {
          this.finishing.set(false);
          this.finishOpen.set(false);
          this.load();
        },
        error: () => {
          this.finishing.set(false);
          this.finishFailed.set(true);
        },
      });
  }

  async confirmReopen(): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('trips.detail.reopen.header'),
      message: this._transloco.translate('trips.detail.reopen.message'),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('trips.detail.reopen.confirm'),
          handler: () => this._tripsService.reopenTrip(this.tripId).subscribe({ next: () => this.load() }),
        },
      ],
    });
    await alert.present();
  }

  // ─── Story panel ───────────────────────────────────────────────────────────
  openStory(): void {
    this.storyPanelOpen.set(true);
  }

  onStoryPanelClosed(): void {
    this.storyPanelOpen.set(false);
  }

  /** The article shown in the story card; on failure the card with the Open button stays. */
  private _loadStoryEntry(id: number | null): void {
    if (this.storyEntry()?.id !== id) this.storyEntry.set(null);
    if (id == null) return;
    this._journalApi.getEntry(id).subscribe({
      next: entry => {
        if (this._storyEntryId() === id) this.storyEntry.set(entry);
      },
      error: () => this.storyEntry.set(null),
    });
  }

  openStoryEntry(): void {
    const id = this.trip()?.journal_entry_id;
    if (id) void this._navCtrl.navigateForward(`${BLOG_ROUTES.view.fullPath}/${id}`);
  }

  async onStorySaved(entryId: number): Promise<void> {
    this.storyPanelOpen.set(false);
    this.load();
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('trips.story.savedToast'),
      duration: 3000,
      color: 'success',
      position: 'top',
    });
    void toast.present();
    void this._navCtrl.navigateForward(`${BLOG_ROUTES.edit.fullPath}/${entryId}/edit`);
  }

  // ─── Memory panel ──────────────────────────────────────────────────────────
  /** New memory, optionally linked to an expense. */
  openAddMemory(expense: TripExpense | null = null): void {
    this.editingMoment.set(null);
    this.memoryExpense.set(expense);
    this.momentPanelOpen.set(true);
  }

  /** Tapping a diary photo opens the full-size viewer on that memory's photos (not the edit panel). */
  openPhotos(card: MemoryCardVm, index: number, event: Event): void {
    event.stopPropagation();
    const all = this._photosByContext().get(`trip_moment:${card.moment.id}`) ?? [];
    const name = this.trip()?.name ?? '';
    this._photoViewer.open(all.map(p => p.url), index, card.moment.text ?? 'Photo', [], {
      photos: toSharePhotos(all, name),
      refresh: async () => toSharePhotos(await firstValueFrom(this._tripsService.getTripPhotos(this.tripId)), name),
    });
  }

  /** Tapping a memory card: read-only view (edit through the pencil in the view / on the card). */
  openViewMoment(moment: TripMoment): void {
    this.viewingMomentId.set(moment.id);
  }

  closeView(): void {
    this.viewingMomentId.set(null);
  }

  /** Pencil in the view header: swap the view for the memory edit panel. */
  editFromView(): void {
    const m = this.viewedMoment();
    this.viewingMomentId.set(null);
    if (m) this.openEditMoment(m);
  }

  /** Linked-expense line of the memory view: close the view, then open that expense's edit panel. */
  openExpenseFromView(expense: TripExpense): void {
    this.viewingMomentId.set(null);
    this.setTab('expenses');
    this.openEditExpense(expense);
  }

  openEditMoment(moment: TripMoment): void {
    if (moment.can_edit === false) return;
    this.editingMoment.set(moment);
    this.memoryExpense.set(null);
    this.momentPanelOpen.set(true);
  }

  onMomentPanelClosed(): void {
    this.momentPanelOpen.set(false);
    this.editingMoment.set(null);
    this.memoryExpense.set(null);
    this.momentRestore.set(null);
  }

  /** An expense/memory was saved but its photos failed: the panel stays open, only the list behind it refreshes. */
  onEntryKeptOpen(): void {
    this.load();
  }

  onMomentChanged(saved?: TripMoment): void {
    this.onMomentPanelClosed();
    this.load(() => {
      if (saved) this._revealSaved('moment', saved.id);
    });
  }

  /** After a save: make sure the item's tab is active, scroll its card into view and flash it so the user sees where it went. */
  private _revealSaved(kind: 'expense' | 'moment', id: number): void {
    if (kind === 'expense') {
      // A category filter that hides the saved expense would hide the card as well.
      const f = this.filter();
      const saved = (this.trip()?.expenses ?? []).find(e => e.id === id);
      if (f && saved && saved.category !== f) this.filter.set(null);
      this.setTab('expenses');
    } else {
      this.setTab('diary');
    }
    const selector = `[data-${kind}-id="${id}"]`;
    let tries = 0;
    const attempt = (): void => {
      const el = this._host.nativeElement.querySelector<HTMLElement>(selector);
      if (!el) {
        if (++tries < 10) setTimeout(attempt, 60);
        return;
      }
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      el.classList.remove('td-flash');
      void el.offsetWidth; // restart the animation when the same card is saved twice
      el.classList.add('td-flash');
      setTimeout(() => el.classList.remove('td-flash'), 1600);
    };
    setTimeout(attempt, 60);
  }

  /** Delete a memory from its diary card (the form has no delete — see the page-actions rule). */
  async confirmDeleteMoment(moment: TripMoment): Promise<void> {
    if (moment.can_delete === false) return;
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('trips.moment.delete.header'),
      message: this._transloco.translate('trips.moment.delete.message'),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.delete'),
          role: 'destructive',
          handler: () => this._tripsService.deleteMoment(moment.id).subscribe({ next: () => this.load(), error: () => this.load() }),
        },
      ],
    });
    await alert.present();
  }

  /** Expense row action: open its memory, or start one. */
  openExpenseMemory(row: ExpenseRowVm): void {
    if (row.memories.length) this.openViewMoment(row.memories[0]);
    else this.openAddMemory(row.expense);
  }

  /** Tapping the linked-expense chip of a memory jumps to that expense. */
  openLinkedExpense(expense: TripExpense): void {
    this.setTab('expenses');
    this.openEditExpense(expense);
  }

  // ─── Expense panel ─────────────────────────────────────────────────────────
  openAddExpense(): void {
    this.editingExpense.set(null);
    this.expensePanelOpen.set(true);
  }

  /** A shared-only user cannot touch what lives in the owner's Istoric / Documents. */
  private _isLocked(expense: TripExpense, trip: Trip | null = this.trip()): boolean {
    return trip?.car_access === false && (expense.maintenance_record_id != null || expense.document_id != null);
  }

  openEditExpense(expense: TripExpense): void {
    if (this._isLocked(expense)) {
      void this._showLockedToast();
      return;
    }
    this.editingExpense.set(expense);
    this.expensePanelOpen.set(true);
  }

  onExpensePanelClosed(): void {
    this.expensePanelOpen.set(false);
    this.editingExpense.set(null);
    this.expenseRestore.set(null);
  }

  /** Saved from the panel: reload, and in ADD mode maybe offer to remember the moment. */
  onExpenseSaved(saved: TripExpense): void {
    const wasAdd = this.editingExpense() === null;
    this.onExpensePanelClosed();
    this.load(() => {
      this._revealSaved('expense', saved.id);
      if (!wasAdd || !this.diaryOn()) return;
      if (NUDGE_CATEGORIES.includes(saved.category)) void this._maybeNudge(saved);
    });
  }

  onExpenseAction(action: ListRowAction, row: ExpenseRowVm): void {
    if (row.locked && action === 'delete') {
      void this._showLockedToast();
      return;
    }
    if (action === 'delete' && row.expense.can_delete === false) return;
    if (action === 'view' || action === 'edit') this.openEditExpense(row.expense);
    else if (action === 'delete') void this.confirmDeleteExpense(row.expense);
    else if (action === 'renew') this.openExpenseMemory(row);
  }

  private async _showLockedToast(): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('trips.share.expenseLocked'),
      duration: 3500,
      position: 'top',
    });
    void toast.present();
  }

  async confirmDeleteExpense(expense: TripExpense): Promise<void> {
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('trips.detail.deleteExpense.header'),
      message: this._transloco.translate(
        expense.maintenance_record_id != null
          ? 'trips.detail.deleteExpense.messageLinked'
          : 'trips.detail.deleteExpense.message',
        { name: expense.description },
      ),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.delete'),
          role: 'destructive',
          handler: () => this._deleteExpense(expense),
        },
      ],
    });
    await alert.present();
  }

  private _deleteExpense(expense: TripExpense): void {
    this._tripsService.deleteExpense(expense.id).subscribe({ next: () => this.load(), error: () => this.load() });
  }

  // ─── Friendly nudge ────────────────────────────────────────────────────────
  private _nudgeKey(): string {
    return `hau.trip.nudge.${this.tripId}`;
  }

  private _lastNudgeAt(): number {
    try {
      const raw = sessionStorage.getItem(this._nudgeKey());
      if (raw) return Number(raw) || 0;
    } catch {
      /* storage unavailable — fall back to memory */
    }
    return this._nudgeMemory.get(this.tripId) ?? 0;
  }

  private _markNudged(): void {
    const now = Date.now();
    this._nudgeMemory.set(this.tripId, now);
    try {
      sessionStorage.setItem(this._nudgeKey(), String(now));
    } catch {
      /* ignore */
    }
  }

  /** At most one nudge per 30 minutes per trip; sits above the FAB. */
  private async _maybeNudge(expense: TripExpense): Promise<void> {
    if (Date.now() - this._lastNudgeAt() < NUDGE_MIN_GAP_MS) return;
    this._markNudged();
    const fab = this._fab()?.nativeElement;
    // On desktop both are hidden and the toast just sits at the bottom.
    const anchor =
      fab && fab.getBoundingClientRect().height > 0
        ? fab
        : // The shell "+" replaced the page FAB: sit above the tab bar instead.
          (document.querySelector<HTMLElement>('.hau-bottom-tabs') ?? undefined);
    const variant = Math.floor(Math.random() * NUDGE_VARIANTS);
    await this._nudgeToast?.dismiss();
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate(`trips.detail.nudge.msg${variant}`),
      duration: 4500,
      position: 'bottom',
      positionAnchor: anchor,
      swipeGesture: 'vertical',
      cssClass: 'td-nudge-toast',
      buttons: [
        {
          text: this._transloco.translate('trips.detail.nudge.cta'),
          handler: () => {
            const current = (this.trip()?.expenses ?? []).find(e => e.id === expense.id) ?? expense;
            this.openAddMemory(current);
          },
        },
      ],
    });
    this._nudgeToast = toast;
    await toast.present();
  }

  // ─── Trip edit / delete ────────────────────────────────────────────────────
  openEditTrip(): void {
    this.tripFormOpen.set(true);
  }

  onTripFormClosed(): void {
    this.tripFormOpen.set(false);
  }

  onTripSaved(): void {
    this.tripFormOpen.set(false);
    this.load();
  }

  async confirmDeleteTrip(): Promise<void> {
    const trip = this.trip();
    if (!trip) return;
    // Back to wherever the report was opened from (car tab or the all-cars page).
    const fallback = this.carId && this.carAccess() ? tripsListPath(this.carId) : HAU_ROUTES.trips.fullPath;
    await this._removal.confirm(trip, () => void this._navHistory.backAfterDelete(undefined, { fallback }));
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────
  private _notBeforeStart() {
    return (control: AbstractControl): ValidationErrors | null => {
      const start = isoDay(this.trip()?.start_date);
      return control.value && start && control.value < start ? { endBeforeStart: true } : null;
    };
  }

  private _kmNotBeforeStart() {
    return (control: AbstractControl): ValidationErrors | null => {
      const start = this.trip()?.start_mileage;
      const v = control.value;
      return v != null && v !== '' && start != null && Number(v) < start ? { endBeforeStart: true } : null;
    };
  }

  private _effectiveEnd(trip: Trip): string {
    const start = isoDay(trip.start_date);
    const end = isoDay(trip.end_date);
    if (end) return end;
    const last = trip.summary?.last_expense_at ? expenseDay(trip.summary.last_expense_at) : '';
    const today = todayIsoDay();
    const candidate = trip.finished_at
      ? isoDay(trip.finished_at) || last || start
      : isTripOngoing(trip)
        ? today
        : last || start;
    return candidate < start ? start : candidate;
  }

  private _toRow(expense: TripExpense, trip: Trip): ExpenseRowVm {
    const cfg = tripCategoryConfig(expense.category);
    const foreign = expense.currency !== trip.currency;
    const time = formatTripTime(expense.spent_at, expense.spent_time_known);
    const memories = this.diaryOn() ? (this._memoriesByExpense().get(expense.id) ?? []) : [];
    return {
      at: new Date(expense.spent_at).getTime(),
      timeKnown: expense.spent_time_known !== false,
      expense,
      memories,
      photoCount: this.diaryOn() ? (this._photoCountByExpense().get(expense.id) ?? 0) : 0,
      memoryLabel: this._transloco.translate(memories.length ? 'trips.detail.memory.open' : 'trips.detail.memory.add'),
      memoryIcon: memories.length ? 'heart' : 'heart-outline',
      locked: this._isLocked(expense, trip),
      icon: cfg.icon,
      colorVar: cfg.colorVar,
      tintVar: cfg.tintVar,
      amount: formatAmount(expense.amount, expense.currency),
      converted:
        foreign && expense.amount_trip != null ? `≈ ${formatAmount(expense.amount_trip, trip.currency)}` : null,
      unconverted: foreign && expense.amount_trip == null,
      meta: [expense.location_name, time].filter(Boolean).join(' · '),
      vignette: expense.vignette
        ? { country: expense.vignette.country_code, until: formatTripDay(expense.vignette.expiry_date) }
        : null,
    };
  }

  private _toMemoryCard(moment: TripMoment, trip: Trip): MemoryCardVm {
    const time = formatTripTime(moment.happened_at, moment.happened_time_known);
    const photos = this._photosByContext().get(`trip_moment:${moment.id}`) ?? [];
    const linked = moment.expense_id != null ? (trip.expenses ?? []).find(e => e.id === moment.expense_id) : undefined;
    const cfg = linked ? tripCategoryConfig(linked.category) : null;
    return {
      at: new Date(moment.happened_at).getTime(),
      timeKnown: moment.happened_time_known !== false,
      moment,
      meta: [moment.location_name, time].filter(Boolean).join(' · '),
      stars: moment.rating ? [1, 2, 3, 4, 5].map(n => n <= moment.rating!) : [],
      thumbs: photos.slice(0, 3),
      photoCount: photos.length,
      linked:
        linked && cfg
          ? {
              expense: linked,
              icon: cfg.icon,
              colorVar: cfg.colorVar,
              tintVar: cfg.tintVar,
              amount: formatAmount(linked.amount, linked.currency),
            }
          : null,
    };
  }
}
