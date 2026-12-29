import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  OnDestroy,
  OnInit,
  Output,
  Renderer2,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonIcon, IonSpinner, NavController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  checkmarkCircleOutline,
  checkmarkOutline,
  closeOutline,
  locateOutline,
  locationOutline,
  receiptOutline,
  chevronDownOutline,
  linkOutline,
} from 'ionicons/icons';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, take, timeout } from 'rxjs/operators';
import { CarDto } from '@hau/autogenapi/models';
import { CARS_ROUTES, CarDetailsFacade } from '@hau/features/cars';
import { AiQuotaService } from '@hau/core/ai-quota.service';
import { GeolocationService, GeoFailReason } from '@hau/core/device/geolocation.service';
import { stripImageMetadata } from '@hau/shared/utils/image-resize.util';
import { ContextFile, UploadService } from '@hau/core/upload/upload.service';
import { SegmentedControlComponent } from '@hau/shared/component/segmented-control/segmented-control.component';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import {
  ImageSourcePickerComponent,
  ImageSourceSelection,
} from '@hau/shared/component/image-source-picker/image-source-picker.component';
import { COMMON_CURRENCIES } from '@hau/shared/config/currency.config';
import { DuplicateExpensePromptService, DuplicateResolutionFields } from '@hau/shared/services/duplicate-expense-prompt.service';
import { PlaceFieldComponent } from '@hau/shared/component/place-field/place-field.component';
import { GeoBias, PlaceValue } from '@hau/core/geo/geo.model';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import {
  VIGNETTE_COUNTRIES,
  countryNameKey,
  vignetteCountryConfig,
  vignetteExpiryFor,
} from '@hau/shared/config/vignette-country.config';
import { TRIP_CATEGORY_CONFIG } from '../trip-categories.config';
import {
  Trip,
  TripExpense,
  TripExpenseCategory,
  TripExpensePayload,
  TripLocationSource,
  TripReceiptExtraction,
} from '../trips.model';
import { QuickChip, QuickChipsComponent } from '@hau/shared/component/quick-chips/quick-chips.component';
import { TripDraftRestore, TripDraftService } from '../trip-draft.service';
import { TripsService } from '../trips.service';
import { isNetworkError, TripOutboxService, UnsentPhoto } from '../trip-outbox.service';
import { OfflineScope } from '@hau/core/offline/offline-scope';
import {
  catchUpDay,
  formatTripDay,
  invalidFieldsFromError,
  lastTripLocation,
  lastTripPlace,
  nowTimeString,
  toNumberOrNull,
  todayIsoDay,
  toIsoWithOptionalTime,
} from '../trips.util';

/** Same currency list as the trip form: the app's common ones, then typical road-trip destinations. */
const EXPENSE_CURRENCIES: readonly string[] = Array.from(
  new Set([...COMMON_CURRENCIES, 'HUF', 'PLN', 'CZK', 'GBP', 'CHF', 'TRY', 'RSD']),
);

interface StagedPhoto {
  file: File;
  previewUrl: string;
  /** True when it came from the receipt scan (a re-scan replaces it). */
  fromScan: boolean;
}

interface ExistingPhoto {
  file: ContextFile;
  url: string | null;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** A photo upload of a new entry with no answer after this long is left to the outbox. */
const UPLOAD_GIVE_UP_MS = 60_000;
const SCAN_GIVE_UP_MS = 30_000;

/**
 * Add / edit a trip expense in a full-screen panel (same mechanism as `TripFormComponent`).
 *
 * Usage: `@if (open) { <app-trip-expense-panel [trip]="trip" [expense]="editing" (closed)="..." (saved)="..."> }`.
 * `expense = null` adds one. It saves and uploads the receipt photo(s) through the services
 * itself; `saved` carries the server's expense.
 */
const DEFAULT_VIGNETTE_COUNTRY = 'RO';

@Component({
  selector: 'app-trip-expense-panel',
  templateUrl: 'trip-expense-panel.component.html',
  styleUrls: ['./trip-expense-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    IonIcon,
    IonSpinner,
    TranslocoPipe,
    FullscreenPanelComponent,
    FormFieldComponent,
    DropdownComponent,
    SegmentedControlComponent,
    ImageSourcePickerComponent,
    QuickChipsComponent,
    PlaceFieldComponent,
  ],
})
export class TripExpensePanelComponent implements OnInit, OnDestroy {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _tripsService = inject(TripsService);
  private readonly _upload = inject(UploadService);
  private readonly _aiQuota = inject(AiQuotaService);
  private readonly _geo = inject(GeolocationService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _navCtrl = inject(NavController);
  private readonly _carDetails = inject(CarDetailsFacade);
  private readonly _drafts = inject(TripDraftService);
  private readonly _outbox = inject(TripOutboxService);
  /** Native creates: sent with every save attempt of this form, so a repeat never adds a second entry. */
  private _clientId = this._outbox.newClientId();
  private _scope: OfflineScope | null = null;

  protected readonly InputType = InputType;
  readonly categories = TRIP_CATEGORY_CONFIG;

  @Input({ required: true }) trip!: Trip;
  /** False for a user the trip was shared with who cannot open the car: no Istoric link, no vignette document. */
  @Input() carAccess = true;
  /** Existing expense to edit; `null` adds a new one. */
  @Input() expense: TripExpense | null = null;

  /** Form state rescued from a page reload (see `TripDraftService`); prefills the panel instead of the defaults. */
  @Input() restore: TripDraftRestore | null = null;

  @Output() readonly closed = new EventEmitter<void>();
  /** No signal: stored on the phone to be sent later; the parent closes the panel. */
  @Output() readonly queued = new EventEmitter<void>();
  @Output() readonly saved = new EventEmitter<TripExpense>();
  /** The expense is saved but some photos did not upload: the panel stays open (now editing it) so the parent only refreshes. */
  @Output() readonly savedKeepOpen = new EventEmitter<TripExpense>();

  readonly submitting = signal(false);
  readonly saveFailed = signal(false);
  /** The expense was saved but at least one photo did not upload (the failed ones stay staged for a retry). */
  readonly photosFailed = signal(false);
  /** Message of the transient error banner shown after a failed save. */
  private readonly _duplicatePrompt = inject(DuplicateExpensePromptService);
  readonly errorToast = signal<string | null>(null);
  private _toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** "Draft restored" banner (same in-panel toast element as the error one). */
  readonly draftNotice = signal(false);
  private _draftTimer: ReturnType<typeof setTimeout> | undefined;
  /** True once the user did something worth keeping; false again after the draft was discarded for good. */
  private _draftActive = false;
  private _draftOff = false;
  private readonly _flushDraft = (): void => {
    if (this._draftActive && document.visibilityState === 'hidden') this.persistDraftNow();
  };

  // ── Scan ──
  readonly scanning = signal(false);
  readonly scanMessage = signal<{ kind: 'ok' | 'error' | 'warn'; text: string } | null>(null);
  readonly scanWarnings = signal<string[]>([]);
  /** Form fields filled by the receipt scan (shows the "from receipt" tag until the user edits them). */
  readonly scanFilled = signal<ReadonlySet<string>>(new Set());

  // ── Location ──
  readonly locating = signal(false);
  readonly locationFailed = signal(false);
  /** Why the explicit "use my current location" failed (explained under the place field). */
  readonly locateReason = signal<GeoFailReason | null>(null);
  private _latitude: number | null = null;
  private _longitude: number | null = null;
  private _countryCode: string | null = null;
  private _locationSource: TripLocationSource | null = null;
  /** True once the user picked a currency themselves (or a scan set one): GPS then leaves it alone. */
  private _currencyChosen = false;

  // ── Photos ──
  readonly stagedPhotos = signal<StagedPhoto[]>([]);
  readonly existingPhotos = signal<ExistingPhoto[]>([]);
  private _removedFileIds: number[] = [];

  // ── Details disclosure (add mode on a phone starts collapsed) ──
  readonly detailsOpen = signal(true);

  // ── Fuel vs. electric (same rule as the Istoric fuel form: the car's fuel type decides) ──
  readonly car = signal<CarDto | null>(null);
  readonly energyMode = signal<'FUEL' | 'ELECTRIC'>('FUEL');

  currencyOptions: DropdownOption[] = [];
  private _destroyed = false;

  readonly form = new FormGroup({
    category: new FormControl<TripExpenseCategory | null>(null, [Validators.required]),
    amount: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
    currency: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    // Optional for the user: left empty it is saved as the automatic text (`autoDescription`).
    description: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    // Empty on purpose in add mode: the user sets them (quick chips) or a scanned bill does.
    date: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    // Optional: empty = only the day is known (sent as 12:00 + spent_time_known=false).
    time: new FormControl<string>('', { nonNullable: true }),
    fuel_liters: new FormControl<number | null>(null, [Validators.min(0)]),
    energy_kwh: new FormControl<number | null>(null, [Validators.min(0)]),
    mileage: new FormControl<number | null>(null, [Validators.min(0), Validators.pattern(/^\d+$/)]),
    location_name: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    notes: new FormControl<string>('', { nonNullable: true }),
    // TOLLS only: also create the vignette document (country + period from the Documents config).
    vignette_on: new FormControl<boolean>(false, { nonNullable: true }),
    vignette_country: new FormControl<string>(DEFAULT_VIGNETTE_COUNTRY, { nonNullable: true }),
    vignette_duration: new FormControl<string>('', { nonNullable: true }),
    // Optional: empty = the expense date.
    vignette_start: new FormControl<string>('', { nonNullable: true }),
  });

  /** Vignette countries with quick-pick periods (RO first). */
  readonly vignetteCountryOptions: DropdownOption[] = VIGNETTE_COUNTRIES.map(c => ({
    value: c.code,
    label: this._transloco.translate(countryNameKey(c.code)),
    flag: c.code,
  }));

  constructor() {
    addIcons({
      alertCircleOutline,
      checkmarkCircleOutline,
      checkmarkOutline,
      closeOutline,
      locateOutline,
      locationOutline,
      receiptOutline,
      chevronDownOutline,
      linkOutline,
    });
  }

  get isEdit(): boolean {
    return this.expense !== null;
  }

  get isTolls(): boolean {
    return this.form.controls.category.value === 'TOLLS';
  }

  get vignetteOptions(): { value: string; label: string }[] {
    return [
      { value: 'off', label: this._transloco.translate('trips.expense.vignette.no') },
      { value: 'on', label: this._transloco.translate('trips.expense.vignette.yes') },
    ];
  }

  get vignetteOn(): boolean {
    return this.isTolls && this.form.controls.vignette_on.value;
  }

  setVignetteOn(on: boolean): void {
    this.form.controls.vignette_on.setValue(on);
    if (on && !this.form.controls.vignette_duration.value) this.onVignetteCountryChange(this.form.controls.vignette_country.value);
  }

  /** Switching country resets the period to that country's usual one. */
  onVignetteCountryChange(code: string): void {
    this.form.controls.vignette_duration.setValue(vignetteCountryConfig(code)?.defaultDuration ?? vignetteCountryConfig(code)?.durations[0]?.key ?? '');
  }

  get vignetteDurationOptions(): DropdownOption[] {
    const cfg = vignetteCountryConfig(this.form.controls.vignette_country.value);
    return (cfg?.durations ?? []).map(d => ({
      value: d.key,
      label: this._transloco.translate(`documents.vignette.durations.${d.key}`),
    }));
  }

  /** Computed last valid day, shown in the hint ("" while the period is unknown). */
  get vignetteExpiry(): string {
    const f = this.form.controls;
    const duration = vignetteCountryConfig(f.vignette_country.value)?.durations.find(d => d.key === f.vignette_duration.value);
    const start = f.vignette_start.value || f.date.value;
    return duration && start ? formatTripDay(vignetteExpiryFor(start, duration)) : '';
  }

  get isFuel(): boolean {
    return this.form.controls.category.value === 'FUEL';
  }

  /** Plain hybrids and plug-ins can do either, so they get a Fuel / Electric switch (as in Istoric). */
  get isHybridCar(): boolean {
    const ft = this.car()?.fuel_type;
    return ft === 'HYBRID' || ft === 'PLUGIN_HYBRID';
  }

  get showLiters(): boolean {
    return this.isFuel && this.energyMode() === 'FUEL';
  }

  get showKwh(): boolean {
    return this.isFuel && this.energyMode() === 'ELECTRIC';
  }

  /** Placeholder for the odometer: the car's current reading, never a value. */
  get mileagePlaceholder(): string {
    const m = this.car()?.current_mileage;
    return m != null ? String(m) : '';
  }

  setEnergyMode(mode: 'FUEL' | 'ELECTRIC'): void {
    if (this.energyMode() === mode) return;
    this.energyMode.set(mode);
    // One axis only: clear the other quantity so a stray litres+kWh pair can't be saved.
    this.form.controls[mode === 'ELECTRIC' ? 'fuel_liters' : 'energy_kwh'].setValue(null);
    this._scheduleDraft();
  }

  /** Edit mode of a linked expense: close the panel, then open the Istoric record. */
  openInIstoric(): void {
    const id = this.expense?.maintenance_record_id;
    if (id == null) return;
    this._discardDraft();
    this.closed.emit();
    void this._navCtrl.navigateForward(
      `${CARS_ROUTES.details.fullPath}/${this.trip.car_id}/${CARS_ROUTES.istoric.path}/${id}`,
    );
  }

  get convertHint(): boolean {
    const c = this.form.controls.currency.value;
    return !!c && c !== this.trip.currency;
  }

  get photoCount(): number {
    return this.stagedPhotos().length + this.existingPhotos().length;
  }

  /** One-line summary while the details are collapsed: what is filled in, else what can be added there. */
  get summaryLine(): string {
    const f = this.form.controls;
    const parts: { key: string; filled: boolean }[] = [
      { key: 'notes', filled: !!f.notes.value.trim() },
      { key: 'receipt', filled: this.photoCount > 0 },
    ];
    const shown = parts.some(p => p.filled) ? parts.filter(p => p.filled) : parts;
    return shown.map(p => this._t(`summary.${p.key}`)).join(', ');
  }

  /** Text saved when the user leaves "What was it for?" empty: "{{category}} · {{city}}", or just the category. */
  get autoDescription(): string {
    const cfg = this.categories.find(c => c.value === this.form.controls.category.value);
    if (!cfg) return '';
    const label = this._transloco.translate(cfg.labelKey);
    const city = this.form.controls.location_name.value.split(',')[0].trim();
    return city ? `${label} · ${city}` : label;
  }

  /** Example text per category for the description field. */
  get descriptionPlaceholder(): string {
    const cat = this.form.controls.category.value;
    return this._t(cat ? `placeholders.descriptionBy.${cat}` : 'placeholders.description');
  }

  /** Shows what an empty description will become (only when empty and a category is picked). */
  get descriptionHint(): string {
    const auto = this.autoDescription;
    return auto && !this.form.controls.description.value.trim()
      ? this._transloco.translate('trips.expense.placeholders.descriptionAuto', { text: auto })
      : '';
  }

  /** Quick fills for date / time (add mode only). The "same day" chip shows up for finished / out-of-range trips. */
  get whenChips(): QuickChip[] {
    const chips: QuickChip[] = [
      { id: 'now', label: this._t('when.now') },
      { id: 'today', label: this._t('when.today') },
    ];
    const past = catchUpDay(this.trip);
    if (past) {
      const date = formatTripDay(past.day);
      chips.push({
        id: `day:${past.day}`,
        label: this._transloco.translate(`trips.expense.when.${past.fromExpense ? 'sameAsLastExpense' : 'lastDayOfTrip'}`, { date }),
      });
    }
    return chips;
  }

  private _placeCache: { key: string; value: PlaceValue | null } = { key: '', value: null };

  /** The place as the place field wants it, rebuilt from the form's name + the coordinates kept next to it. */
  get placeValue(): PlaceValue | null {
    const name = this.form.controls.location_name.value;
    if (!name.trim() && this._latitude === null) return null;
    const key = [name, this._latitude, this._longitude, this._countryCode, this._locationSource].join('|');
    if (this._placeCache.key !== key) {
      this._placeCache = {
        key,
        value: {
          name,
          label: null,
          lat: this._latitude,
          lng: this._longitude,
          country_code: this._countryCode,
          currency: null,
          source: this._locationSource ?? 'manual',
        },
      };
    }
    return this._placeCache.value;
  }

  /** The trip's most recent named place, offered as a one-tap "Last place" chip. */
  get lastPlace(): PlaceValue | null {
    return (this._lastPlaceCache ??= lastTripPlace(this.trip));
  }
  private _lastPlaceCache: PlaceValue | null | undefined;

  /** Last place recorded in this trip, else the device position already read: ranks search hits and centres the map. */
  get placeBias(): GeoBias | null {
    return lastTripLocation(this.trip) ?? (this._latitude !== null && this._longitude !== null ? { lat: this._latitude, lng: this._longitude } : null);
  }

  /** The user typed, picked a suggestion or confirmed a map pin. */
  onPlaceChange(p: PlaceValue | null): void {
    this.locateReason.set(null);
    this.form.controls.location_name.setValue(p?.name ?? '', { emitEvent: false });
    this._latitude = p?.lat ?? null;
    this._longitude = p?.lng ?? null;
    this._countryCode = p?.country_code ?? null;
    this._locationSource = p ? p.source : null;
    this._clearFilled('location_name');
    // Currency follows a picked place, unless the user (or a bill) already chose one.
    if (p?.currency && p.lat !== null && !this._currencyChosen) {
      this._setOptions(p.currency);
      this.form.controls.currency.setValue(p.currency.toUpperCase(), { emitEvent: false });
    }
    this.form.controls.location_name.markAsDirty();
    this.form.markAsDirty();
    this._scheduleDraft();
  }

  get locationHint(): string | null {
    if (this.locating()) return this._transloco.translate('trips.expense.location.locating');
    if (this.locationFailed()) return this._transloco.translate('trips.expense.location.unavailable');
    return null;
  }

  isScanFilled(name: string): boolean {
    return this.scanFilled().has(name);
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header — move the host to <body> (same as TripFormComponent).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);

    const e = this.expense;
    if (e && (e.energy_kwh != null || e.fuel_liters != null)) {
      this.energyMode.set(e.energy_kwh != null ? 'ELECTRIC' : 'FUEL');
    }
    this._carDetails.currentCar$.pipe(take(1), takeUntilDestroyed(this._destroyRef)).subscribe(car => {
      if (!car || car.id !== this.trip.car_id) return;
      this.car.set(car);
      const decided = e && (e.energy_kwh != null || e.fuel_liters != null);
      if (!decided) this.energyMode.set(car.fuel_type === 'ELECTRIC' ? 'ELECTRIC' : 'FUEL');
    });
    if (e) {
      const d = new Date(e.spent_at);
      this._currencyChosen = true;
      this._latitude = e.latitude;
      this._longitude = e.longitude;
      this._countryCode = e.country_code;
      this._locationSource = e.location_source;
      this._setOptions(e.currency);
      this.form.patchValue(
        {
          category: e.category,
          amount: e.amount,
          currency: e.currency,
          description: e.description,
          date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
          time: e.spent_time_known === false ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`,
          fuel_liters: e.fuel_liters,
          energy_kwh: e.energy_kwh,
          mileage: e.mileage,
          location_name: e.location_name ?? '',
          notes: e.notes ?? '',
          ...(e.vignette
            ? {
                vignette_on: true,
                vignette_country: e.vignette.country_code,
                vignette_duration: e.vignette.duration_key ?? '',
                vignette_start: e.vignette.start_date ? e.vignette.start_date.slice(0, 10) : '',
              }
            : {}),
        },
        { emitEvent: false },
      );
      this._loadExistingPhotos(e.id);
    } else {
      this.detailsOpen.set(!window.matchMedia('(max-width: 767.98px)').matches);
      this._setOptions(this._lastUsedCurrency());
      this.form.controls.currency.setValue(this._lastUsedCurrency(), { emitEvent: false });
    }

    if (this.restore) this._applyRestore(this.restore);

    // User-driven changes only (programmatic patches use `emitEvent: false`).
    this.form.valueChanges.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => this._scheduleDraft());
    document.addEventListener('visibilitychange', this._flushDraft);
    window.addEventListener('pagehide', this._flushDraft);
    this.form.controls.currency.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => (this._currencyChosen = true));
    for (const name of ['category', 'amount', 'currency', 'description', 'date', 'time', 'fuel_liters'] as const) {
      (this.form.controls[name].valueChanges as Observable<unknown>)
        .pipe(takeUntilDestroyed(this._destroyRef))
        .subscribe(() => this._clearFilled(name));
    }
  }

  ngOnDestroy(): void {
    this._destroyed = true;
    clearTimeout(this._toastTimer);
    clearTimeout(this._draftTimer);
    document.removeEventListener('visibilitychange', this._flushDraft);
    window.removeEventListener('pagehide', this._flushDraft);
    this.stagedPhotos().forEach(p => URL.revokeObjectURL(p.previewUrl));
    this.existingPhotos().forEach(p => p.url && p.url.startsWith('blob:') && URL.revokeObjectURL(p.url));
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  close(): void {
    this._discardDraft();
    this.closed.emit();
  }

  selectCategory(category: TripExpenseCategory): void {
    const ctrl = this.form.controls.category;
    ctrl.setValue(category);
    ctrl.markAsTouched();
    // Fast entry: straight to the amount once a category is picked (add mode only).
    if (!this.isEdit && this.form.controls.amount.value === null) {
      setTimeout(() => this._elRef.nativeElement.querySelector<HTMLInputElement>('#tep-amount')?.focus(), 0);
    }
  }

  toggleDetails(): void {
    this.detailsOpen.update(v => !v);
  }

  /** Date / time quick fills: "now" sets both, "today" the date only, `day:YYYY-MM-DD` that day (time untouched). */
  onWhenChip(id: string): void {
    const f = this.form.controls;
    if (id === 'now') {
      f.date.setValue(todayIsoDay());
      f.time.setValue(nowTimeString());
    } else if (id === 'today') {
      f.date.setValue(todayIsoDay());
    } else if (id.startsWith('day:')) {
      f.date.setValue(id.slice(4));
    }
    f.date.markAsDirty();
    f.time.markAsDirty();
    this._scheduleDraft();
  }

  // ── Receipt scan ───────────────────────────────────────────────────

  async onReceiptSelected(event: ImageSourceSelection): Promise<void> {
    const picked = event.files[0];
    if (!picked || this.scanning()) return;
    this.scanMessage.set(null);
    this.scanWarnings.set([]);
    this.scanning.set(true);

    // Metadata (EXIF / GPS) is removed before the photo goes to the scan service or is staged for upload;
    // a photo whose metadata can't be removed is not sent at all.
    let file: File;
    try {
      file = await stripImageMetadata(picked, 1600, 0.7);
    } catch {
      if (this._destroyed) return;
      this.scanning.set(false);
      this.scanMessage.set({ kind: 'error', text: this._t('scan.error') });
      return;
    }
    if (this._destroyed) return;
    // The scanned photo doubles as the receipt attachment; a re-scan replaces the previous one.
    this._unstageScanPhoto();
    this.stagedPhotos.update(list => [
      ...list,
      { file, previewUrl: URL.createObjectURL(file), fromScan: true },
    ]);
    this._stagedChanged();

    const scan$ = this._tripsService.extractReceipt(file, {
      lang: this._transloco.getActiveLang(),
      currencyHint: this.form.controls.currency.value || this.trip.currency,
    });
    // Saving waits for the scan, so on the phone it gives up: a weak signal must not block an offline save.
    (this._outbox.enabled ? scan$.pipe(timeout(SCAN_GIVE_UP_MS)) : scan$)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: result => {
          this.scanning.set(false);
          // `detected` without any amount / litres / text is as good as nothing: say so instead of silently filling nothing.
          const usable = result.amount != null || result.fuel_liters != null || !!(result.description || result.merchant_name);
          if (!result.detected || !usable) {
            this.scanMessage.set({ kind: 'warn', text: this._t('scan.notDetected') });
          } else {
            this._applyScan(result);
            this.scanMessage.set({ kind: 'ok', text: this._t('scan.filled') });
            this.scanWarnings.set(result.warnings ?? []);
          }
          this._aiQuota.checkWarning();
        },
        error: (err: HttpErrorResponse) => {
          this.scanning.set(false);
          this.scanMessage.set({
            kind: 'error',
            text: this._aiQuota.isQuotaError(err)
              ? this._aiQuota.messageFor(err)
              : err?.status === 503
                ? this._t('scan.unavailable')
                : this._t('scan.error'),
          });
        },
      });
  }

  private _applyScan(r: TripReceiptExtraction): void {
    const f = this.form.controls;
    const filled = new Set(this.scanFilled());
    // The user pressed "scan" on purpose: whatever the receipt says replaces what is in the form (typed values
    // included — keeping them made a scan after a manual attempt look like it filled nothing). Fields the
    // receipt doesn't know are left alone.
    const put = (name: keyof typeof f, value: unknown): void => {
      if (value === null || value === undefined || value === '') return;
      (f[name] as FormControl).setValue(value, { emitEvent: false });
      filled.add(name);
    };

    put('category', r.category);
    const scanDesc = r.description ?? r.merchant_name;
    if (scanDesc) {
      f.description.setValue(scanDesc, { emitEvent: false });
      filled.add('description');
    }
    put('amount', r.amount);
    if (r.currency) {
      this._setOptions(r.currency);
      put('currency', r.currency.toUpperCase());
      if (filled.has('currency')) this._currencyChosen = true;
    }
    put('date', r.date);
    put('time', r.time);
    if ((r.category ?? f.category.value) === 'FUEL' && this.energyMode() === 'FUEL') put('fuel_liters', r.fuel_liters);

    // Receipt wins over GPS for the place (but never over what the user typed).
    const place = r.location_name || [r.city, r.country_code].filter(Boolean).join(', ');
    if (place) {
      f.location_name.setValue(place, { emitEvent: false });
      filled.add('location_name');
      this._locationSource = 'receipt';
      if (r.country_code) this._countryCode = r.country_code.toUpperCase();
      // A position read earlier belongs to somewhere else than the bill's place.
      this._latitude = null;
      this._longitude = null;
    }
    this.scanFilled.set(filled);
    this.form.markAsDirty();
    this._scheduleDraft();
    // The device position is never read automatically after a scan: only the "Use my current location" button does.
  }

  private _clearFilled(name: string): void {
    if (!this.scanFilled().has(name)) return;
    const next = new Set(this.scanFilled());
    next.delete(name);
    this.scanFilled.set(next);
  }

  // ── Location ───────────────────────────────────────────────────────

  /** Reads the device position and reverse-geocodes it. `userInitiated` (button) may override a manual/receipt place and reports failures. */
  async locate(): Promise<void> {
    await this._locate(true);
  }

  private async _locate(userInitiated: boolean): Promise<void> {
    if (this.locating()) return;
    this.locating.set(true);
    this.locationFailed.set(false);
    this.locateReason.set(null);
    const res = await this._geo.getPosition();
    if (this._destroyed) return;
    if (!res.ok) {
      this.locating.set(false);
      // Only the button explains itself; the automatic bill / photo paths stay quiet.
      if (userInitiated) this.locateReason.set(res.reason);
      return;
    }
    const pos = res;
    this._latitude = pos.lat;
    this._longitude = pos.lng;
    this._tripsService
      .reverseGeocode(pos.lat, pos.lng)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: geo => {
          this.locating.set(false);
          const keepPlace = !userInitiated && this._locationSource !== null && this._locationSource !== 'gps';
          if (!keepPlace && geo.location_name) {
            this.form.controls.location_name.setValue(geo.location_name, { emitEvent: false });
            this._clearFilled('location_name');
            this._countryCode = geo.country_code;
            this._locationSource = 'gps';
          } else if (!this._locationSource) {
            this._locationSource = 'gps';
          }
          if (geo.currency && !this._currencyChosen) {
            this._setOptions(geo.currency);
            this.form.controls.currency.setValue(geo.currency, { emitEvent: false });
          }
          this.locationFailed.set(userInitiated && !geo.location_name && !this.form.controls.location_name.value);
        },
        error: () => {
          this.locating.set(false);
          this.locationFailed.set(userInitiated);
        },
      });
  }

  // ── Photos ─────────────────────────────────────────────────────────

  removeStaged(index: number): void {
    const list = [...this.stagedPhotos()];
    const [removed] = list.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    this.stagedPhotos.set(list);
    this._stagedChanged();
  }

  removeExisting(photo: ExistingPhoto): void {
    this._removedFileIds.push(photo.file.fileId);
    this.existingPhotos.update(list => list.filter(p => p !== photo));
  }

  private _unstageScanPhoto(): void {
    const keep: StagedPhoto[] = [];
    for (const p of this.stagedPhotos()) {
      if (p.fromScan) URL.revokeObjectURL(p.previewUrl);
      else keep.push(p);
    }
    this.stagedPhotos.set(keep);
  }

  private _loadExistingPhotos(expenseId: number): void {
    this._upload
      .getFilesForContext('trip_expense', expenseId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(files => {
        const photos: ExistingPhoto[] = files.map(file => ({ file, url: null }));
        this.existingPhotos.set(photos);
        for (const photo of photos) {
          if (!photo.file.mimeType.startsWith('image/')) continue;
          this._upload
            .getReadUrl(photo.file.fileId)
            .pipe(takeUntilDestroyed(this._destroyRef))
            .subscribe(res => {
              photo.url = res.readUrl;
              this.existingPhotos.update(list => [...list]);
            });
        }
      });
  }

  // ── Save ──────────────────────────────────────────────────

  save(): void {
    if (this.submitting() || this.scanning()) return;
    this._clearServerErrors();
    if (!revealInvalidFields(this.form, this._elRef)) return;

    const v = this.form.getRawValue();
    const when = toIsoWithOptionalTime(v.date, v.time);
    const payload: TripExpensePayload = {
      category: v.category as TripExpenseCategory,
      spent_at: when.iso,
      spent_time_known: when.timeKnown,
      description: v.description.trim() || this.autoDescription,
      // Number inputs deliver strings — the API rejects "42" for numeric fields.
      amount: Number(toNumberOrNull(v.amount)),
      currency: v.currency,
      fuel_liters: v.category === 'FUEL' && this.energyMode() === 'FUEL' ? toNumberOrNull(v.fuel_liters) : null,
      energy_kwh: v.category === 'FUEL' && this.energyMode() === 'ELECTRIC' ? toNumberOrNull(v.energy_kwh) : null,
      mileage: v.category === 'FUEL' ? toNumberOrNull(v.mileage) : null,
      location_name: v.location_name.trim().slice(0, 200) || null,
      country_code: this._countryCode,
      latitude: this._latitude,
      longitude: this._longitude,
      location_source: v.location_name.trim() || this._latitude !== null ? this._locationSource : null,
      notes: v.notes.trim() || null,
    };
    if (v.category === 'TOLLS' && v.vignette_on && v.vignette_duration) {
      payload.vignette = {
        country_code: v.vignette_country,
        duration_key: v.vignette_duration,
        ...(v.vignette_start ? { start_date: v.vignette_start } : {}),
      };
    } else if (this.expense?.vignette) {
      // Turned off (or category changed away from tolls) on an expense that had one: remove the document.
      payload.vignette = null;
    }

    this.submitting.set(true);
    this.saveFailed.set(false);
    this.photosFailed.set(false);
    this._scope = this._outbox.scope();
    this._send(payload);
  }

  /** Sends the create/update; on a possible-duplicate 409 (create only) asks the user and resends with the answer. */
  private _send(payload: TripExpensePayload, resolution?: DuplicateResolutionFields): void {
    const create = !this.expense;
    const body = { ...payload, ...resolution, ...(this._clientId ? { client_id: this._clientId } : {}) };
    const request$ = this.expense
      ? this._tripsService.updateExpense(this.expense.id, payload)
      : this._outbox.firstTry(this._tripsService.addExpense(this.trip.id, body));
    request$.subscribe({
      next: saved => this._afterSave(saved, payload, create),
      error: async (err: unknown) => {
        if (create && this._outbox.enabled && isNetworkError(err)) {
          const photos = this.stagedPhotos().map(p => ({ file: p.file }));
          if (await this._queue(payload, photos, undefined, resolution)) return this.queued.emit();
        }
        const dup = this.expense ? null : this._duplicatePrompt.parse(err);
        if (!dup) return this._onSaveError(err);
        const answer = await this._duplicatePrompt.ask(dup);
        if (answer) this._send(payload, answer);
        else this.submitting.set(false); // cancelled: the form stays as it was
      },
    });
  }

  /** Server-side flags from the previous attempt must not block a retry (they clear on edit, not on resubmit). */
  private _clearServerErrors(): void {
    for (const ctrl of Object.values(this.form.controls)) {
      if (ctrl.hasError('server')) ctrl.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** A rejected save must be seen: toast + highlight the fields the API named (the inline note sits below the fold). */
  private _onSaveError(err: unknown): void {
    this.submitting.set(false);
    this.saveFailed.set(true);
    const fields = invalidFieldsFromError(err);
    let highlighted = false;
    for (const name of fields) {
      const ctrl = (this.form.controls as Record<string, AbstractControl>)[name];
      if (!ctrl) continue;
      ctrl.setErrors({ server: true });
      ctrl.markAsTouched();
      highlighted = true;
    }
    if (highlighted && !this.detailsOpen()) this.detailsOpen.set(true);
    this._toast(this._t(highlighted ? 'saveInvalid' : 'saveError'));
    if (highlighted) {
      setTimeout(() =>
        this._elRef.nativeElement.querySelector<HTMLElement>('.hau-field--error')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
    }
  }

  /** In-panel toast (an Ionic toast would sit under this full-screen panel). */
  private _toast(message: string): void {
    this.errorToast.set(message);
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.errorToast.set(null), 4500);
  }

  /**
   * The expense is saved: sync receipt photos. A failed upload doesn't undo the save, but it must be seen: the panel
   * stays open in edit mode on the saved expense (so a retry updates it instead of adding a duplicate), the failed
   * photos stay staged, the ones that uploaded become existing photos, and the draft is kept.
   */
  private _afterSave(saved: TripExpense, payload: TripExpensePayload, created: boolean): void {
    const staged = this.stagedPhotos();
    const later = created && this._outbox.enabled;
    /** Files that got through but were not confirmed: only the confirmation is left. */
    const fileIds = new Map<StagedPhoto, number>();
    const results$: Observable<{ ok: boolean; staged?: StagedPhoto; removedId?: number; error?: unknown }>[] = [
      ...this._removedFileIds.map(id =>
        this._upload.deleteFile(id).pipe(
          map(() => ({ ok: true, removedId: id })),
          catchError(() => of({ ok: false, removedId: id })),
        ),
      ),
      ...staged.map(p => {
        const upload$ = this._upload.uploadFile(p.file, 'trip_expense', saved.id, fileId => fileIds.set(p, fileId));
        return (later ? upload$.pipe(timeout(UPLOAD_GIVE_UP_MS)) : upload$).pipe(
          map(() => ({ ok: true, staged: p })),
          catchError((error: unknown) => of({ ok: false, staged: p, error })),
        );
      }),
    ];
    const sync$ = results$.length ? forkJoin(results$) : of([]);
    sync$.subscribe(async results => {
      const failed = results.filter(r => !r.ok);
      if (later && failed.length && failed.every(r => r.staged && isNetworkError(r.error))) {
        const photos = failed.map(r => ({ file: r.staged!.file, fileId: fileIds.get(r.staged!) }));
        // The entry itself is on the server; its stored copy only waits for these photos.
        if (await this._queue(payload, photos, saved.id)) {
          this.saved.emit(saved);
          return;
        }
      }
      this.submitting.set(false);
      if (results.every(r => r.ok)) {
        this._discardDraft();
        this.saved.emit(saved);
        void this._duplicatePrompt.showMerged(saved.merged_with);
        return;
      }
      // Partial failure: keep the panel, now bound to the saved expense.
      this.expense = saved;
      const uploaded = new Set(results.filter(r => r.ok && r.staged).map(r => r.staged));
      staged.filter(p => uploaded.has(p)).forEach(p => URL.revokeObjectURL(p.previewUrl));
      this.stagedPhotos.set(staged.filter(p => !uploaded.has(p)));
      this._removedFileIds = results.filter(r => !r.ok && r.removedId !== undefined).map(r => r.removedId!);
      this._loadExistingPhotos(saved.id);
      this.photosFailed.set(true);
      this._toast(this._t('photosFailed'));
      this._stagedChanged();
      this.savedKeepOpen.emit(saved);
      void this._duplicatePrompt.showMerged(saved.merged_with);
    });
  }

  /** Stores the create on the phone and finishes the form; `false` when it could not be stored. */
  private async _queue(
    payload: TripExpensePayload,
    photos: UnsentPhoto[],
    serverId?: number,
    resolution?: DuplicateResolutionFields,
  ): Promise<boolean> {
    const stored = await this._outbox.queue({
      clientId: this._clientId!,
      scope: this._scope,
      tripId: this.trip.id,
      kind: 'expense',
      payload,
      photos,
      serverId,
      resolution,
    });
    if (stored) this._discardDraft();
    return stored;
  }

  // ── Draft (survives a page reload, e.g. the browser dropping the tab while the camera is open) ──

  /** Called by the template right before the camera / gallery opens: the page may not come back. */
  persistDraftNow(): void {
    if (this._draftOff || this._destroyed) return;
    this._draftActive = true;
    clearTimeout(this._draftTimer);
    this._drafts.save({
      kind: 'expense',
      tripId: this.trip.id,
      expenseId: this.expense?.id ?? null,
      momentId: null,
      values: {
        form: this.form.getRawValue(),
        energyMode: this.energyMode(),
        scanFilled: Array.from(this.scanFilled()),
        latitude: this._latitude,
        longitude: this._longitude,
        countryCode: this._countryCode,
        locationSource: this._locationSource,
        currencyChosen: this._currencyChosen,
        clientId: this._clientId,
      },
    });
  }

  private _scheduleDraft(): void {
    if (this._draftOff || this._destroyed) return;
    this._draftActive = true;
    clearTimeout(this._draftTimer);
    this._draftTimer = setTimeout(() => this.persistDraftNow(), 400);
  }

  private _stagedChanged(): void {
    if (this._draftOff) return;
    this.persistDraftNow();
    void this._drafts.saveFiles(
      this.trip.id,
      this.stagedPhotos().map(p => ({ file: p.file, flag: p.fromScan })),
    );
  }

  private _discardDraft(): void {
    this._draftOff = true;
    clearTimeout(this._draftTimer);
    this._drafts.clear(this.trip.id);
  }

  private _applyRestore(r: TripDraftRestore): void {
    const v = r.draft.values as {
      form?: Record<string, unknown>;
      energyMode?: 'FUEL' | 'ELECTRIC';
      scanFilled?: string[];
      latitude?: number | null;
      longitude?: number | null;
      countryCode?: string | null;
      locationSource?: TripLocationSource | null;
      currencyChosen?: boolean;
      clientId?: string;
    };
    if (v.clientId && this._clientId) this._clientId = v.clientId;
    if (v.form) {
      const currency = typeof v.form['currency'] === 'string' ? (v.form['currency'] as string) : '';
      if (currency) this._setOptions(currency);
      this.form.patchValue(v.form, { emitEvent: false });
      const f = this.form.controls;
      if (f.notes.value.trim()) this.detailsOpen.set(true);
    }
    if (v.energyMode) this.energyMode.set(v.energyMode);
    this.scanFilled.set(new Set(v.scanFilled ?? []));
    this._latitude = v.latitude ?? null;
    this._longitude = v.longitude ?? null;
    this._countryCode = v.countryCode ?? null;
    this._locationSource = v.locationSource ?? null;
    this._currencyChosen = v.currencyChosen ?? this._currencyChosen;
    this.stagedPhotos.set(
      r.files.map(f => ({ file: f.file, previewUrl: URL.createObjectURL(f.file), fromScan: f.flag })),
    );
    this.form.markAsDirty();
    this._draftActive = true;
    this.draftNotice.set(true);
    setTimeout(() => this.draftNotice.set(false), 4500);
  }

  // ── Helpers ────────────────────────────────────────────────────────

  /** Most recently used currency in this trip, else the trip's report currency. */
  private _lastUsedCurrency(): string {
    const list = this.trip.expenses ?? [];
    if (!list.length) return this.trip.currency;
    const latest = list.reduce((a, b) => (b.spent_at > a.spent_at ? b : a));
    return latest.currency || this.trip.currency;
  }

  /** Rebuilds the (deduplicated) currency options, making sure `extra` is among them. */
  private _setOptions(extra?: string): void {
    const codes = new Set<string>([this.trip.currency, ...(extra ? [extra.toUpperCase()] : []), ...EXPENSE_CURRENCIES]);
    for (const c of this.currencyOptions) codes.add(String(c.value));
    this.currencyOptions = Array.from(codes).map(c => ({ value: c, label: c }));
  }

  private _t(key: string): string {
    return this._transloco.translate(`trips.expense.${key}`);
  }
}
