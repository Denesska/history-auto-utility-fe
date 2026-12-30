import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { UnsavedChangesService } from '@hau/core/navigation/unsaved-changes.service';
import {
  Component,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  CarDto,
  DocumentDto,
  ExtractionResultDto,
} from '@hau/autogenapi/models';
import {
  DOC_TYPE_CONFIG,
  docLabelKey,
  docTypeFormFields,
} from '@hau/shared/config/document-type.config';
import { FeatureService } from '@hau/core/features/feature.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { SupplierApiService, SupplierDto, WithSupplierId } from '@hau/features/supplier';
import { DocumentsFacade } from '@hau/features/documents/state/documents.facade';
import { NavigationPreferencesService } from '@hau/core/navigation/navigation-preferences.service';
import { pickAddCarId } from '@hau/core/navigation/nav-takeover';
import { BootstrapFacade } from '@hau/shared/state/bootstrap/bootstrap.facade';
import { UploadService } from '@hau/core/upload/upload.service';
import { AiQuotaService } from '@hau/core/ai-quota.service';
import { DocumentExtractionService } from '@hau/core/document-extraction.service';
import { DocumentFileService } from '@hau/core/document-file.service';
import { formatDate } from '@hau/shared/utils/formatting.util';
import { calcDocStatus } from '@hau/shared/utils/document-status.util';
import {
  BreadcrumbComponent,
  BreadcrumbItem,
} from '@hau/shared/component/breadcrumb/breadcrumb.component';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import {
  AlertController,
  IonContent,
  IonIcon,
  IonicSafeString,
  IonSpinner,
  NavController,
  ToastController,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  calendarOutline,
  carOutline,
  checkmarkCircleOutline,
  chevronDownOutline,
  closeOutline,
  checkmarkOutline,
  documentTextOutline,
  cloudUploadOutline,
  trashOutline,
  attachOutline,
  informationCircleOutline,
  warningOutline,
  alertCircleOutline,
  checkmarkDoneOutline,
  timeOutline,
  cameraOutline,
  imagesOutline,
  folderOpenOutline,
} from 'ionicons/icons';
import { combineLatest, EMPTY, forkJoin, Observable, of, switchMap, take } from 'rxjs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { resizeImage } from '@hau/shared/utils/image-resize.util';
import {
  DropdownComponent,
  DropdownOption,
} from '@hau/shared/component/dropdown/dropdown.component';
import { ImageSourcePickerComponent } from '@hau/shared/component/image-source-picker/image-source-picker.component';
import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { DefaultCurrencyService } from '@hau/core/currency/default-currency.service';
import {
  COMMON_CURRENCIES,
  DEFAULT_CURRENCY,
} from '@hau/shared/config/currency.config';
import {
  countryNameKey,
  HOME_VIGNETTE_COUNTRY,
  VIGNETTE_COUNTRIES,
  VignetteDuration,
  vignetteCountryConfig,
  vignetteCountryOf,
  vignetteExpiryFor,
} from '@hau/shared/config/vignette-country.config';
import {
  BASE_FILE_ACCEPT,
  isAttachmentOnlyFile,
  isSupportedDocumentFile,
  MAX_OTHER_FILE_SIZE,
  OTHER_DOCUMENT_TYPE,
  OTHER_FILE_ACCEPT,
  withDocumentMimeType,
} from '@hau/shared/utils/other-document.util';

// Mirrors the backend's DocumentExtractionService.SUPPORTED_MIME_TYPES.
const EXTRACTABLE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

/** Vehicle dropdown value of an OTHER document that belongs to no car. */
const NO_CAR = 0;

@Component({
  selector: 'app-documents-form',
  templateUrl: 'documents-form.component.html',
  styleUrls: ['./documents-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    LoaderComponent,
    ImageSourcePickerComponent,
    IonContent,
    IonIcon,
    IonSpinner,
    ReactiveFormsModule,
    TranslocoPipe,
    DropdownComponent,
    FormFieldComponent,
    BreadcrumbComponent,
  ],
})
export class DocumentsFormComponent
  implements OnInit, ViewWillEnter, ViewWillLeave
{
  private readonly _destroyRef = inject(DestroyRef);
  @ViewChild('headerActionsTpl')
  private _headerActionsTpl!: TemplateRef<unknown>;
  @ViewChild('headerStartActionsTpl')
  private _headerStartActionsTpl!: TemplateRef<unknown>;

  private _viewActive = false;

  form!: FormGroup;
  submitting = false;
  uploading = false;
  cars: CarDto[] = [];
  docs: DocumentDto[] = [];
  editDoc: DocumentDto | null = null;

  selectedFile: File | null = null;
  /** The file as picked; `selectedFile` is what gets uploaded (possibly shrunk). */
  private _pickedFile: File | null = null;
  /** Translation key of what is wrong with the file; blocks saving. */
  fileError: string | null = null;
  preparingFile = false;
  private _fileRun = 0;
  private _previousType: string | null = null;
  private _patching = false;
  existingFileName: string | null = null;
  lockedCarId: number | null = null;

  extracting = false;
  extractionResult: ExtractionResultDto | null = null;
  extractionFailed = false;
  extractionServiceUnavailable = false;
  // Set when the AI quota guard answered 429 — shown in the banner instead of the generic failure.
  extractionQuotaMessage: string | null = null;

  readonly docTypes: { value: string; label: string; color: string }[];
  suppliers: SupplierDto[] = [];
  readonly sessionContext = inject(SessionContextService);
  readonly featureService = inject(FeatureService);
  readonly countryOptions: DropdownOption[];
  /** Quick-pick period last chosen for a foreign vignette; drives the end date when the start moves. */
  selectedDurationKey: string | null = null;
  readonly statusOptions: { value: string; label: string }[];

  get isEditMode(): boolean {
    return !!this.editDoc;
  }
  get pageTitle(): string {
    return this._transloco.translate(
      this.isEditMode ? 'documents.form.editTitle' : 'documents.form.addTitle',
    );
  }

  private readonly _navHistory = inject(NavigationHistoryService);
  private readonly _unsaved = inject(UnsavedChangesService);
  /** Serialized form state; hasUnsavedChanges() compares against it. Re-taken while the form is still pristine. */
  private _initialSignature = '';
  /** Set after a successful save so the route guard / beforeunload stop prompting. */
  private _allowLeave = false;
  private readonly _elRef = inject(ElementRef);
  readonly InputType = InputType;
  private readonly _defaultCurrency = inject(DefaultCurrencyService);

  constructor(
    private readonly _fb: FormBuilder,
    private readonly _facade: DocumentsFacade,
    private readonly _nav: NavController,
    private readonly _route: ActivatedRoute,
    private readonly _extractionService: DocumentExtractionService,
    private readonly _aiQuota: AiQuotaService,
    private readonly _upload: UploadService,
    private readonly _transloco: TranslocoService,
    private readonly _alertCtrl: AlertController,
    private readonly _bootstrapFacade: BootstrapFacade,
    private readonly _headerActions: HeaderActionsService,
    private readonly _documentFile: DocumentFileService,
    private readonly _toastCtrl: ToastController,
    private readonly _supplierApi: SupplierApiService,
  ) {
    addIcons({
      addOutline,
      cameraOutline,
      imagesOutline,
      folderOpenOutline,
      calendarOutline,
      carOutline,
      checkmarkCircleOutline,
      chevronDownOutline,
      closeOutline,
      checkmarkOutline,
      documentTextOutline,
      cloudUploadOutline,
      trashOutline,
      attachOutline,
      informationCircleOutline,
      warningOutline,
      alertCircleOutline,
      checkmarkDoneOutline,
      timeOutline,
    });

    this.docTypes = Object.entries(DOC_TYPE_CONFIG).map(([value, cfg]) => ({
      value,
      label: this._transloco.translate(cfg.pickerLabel ?? cfg.label),
      color: cfg.color,
    }));

    this.countryOptions = VIGNETTE_COUNTRIES.map(c => ({
      value: c.code,
      label: this._transloco.translate(countryNameKey(c.code)),
      flag: c.code,
    }));

    this.statusOptions = [
      {
        value: 'Active',
        label: this._transloco.translate('documents.form.statusOptions.active'),
      },
      {
        value: 'Inactive',
        label: this._transloco.translate(
          'documents.form.statusOptions.inactive',
        ),
      },
      {
        value: 'Expired',
        label: this._transloco.translate(
          'documents.form.statusOptions.expired',
        ),
      },
    ];

    this.form = this._fb.group({
      document_type: [null, Validators.required],
      title: [null],
      notes: [null, Validators.maxLength(1000)],
      car_id: [null, Validators.required],
      provider: [null],
      policy_series: [null],
      policy_number: [null],
      status: ['Active'],
      issue_date: [null, Validators.required],
      expiry_date: [null, Validators.required],
      no_expiry: [false],
      itp_two_years: [false],
      premium: [null],
      currency: [null],
      bonus_malus_class: [null],
      policyholder: [null],
      cnp_id: [null],
      country: [HOME_VIGNETTE_COUNTRY],
      supplier_id: [null],
    });

    this.form
      .get('no_expiry')!
      .valueChanges.pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe((noExpiry: boolean) => this.toggleExpiryValidation(noExpiry));

    this.toggleExpiryValidation(this.form.get('no_expiry')!.value);

    this.form
      .get('document_type')!
      .valueChanges.pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(type => this.onDocumentTypeChange(type));

    this.form
      .get('itp_two_years')!
      .valueChanges.pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => {
        if (this.hasAutoExpiryLogic) this.applyExpiryFromStart();
      });

    this.form
      .get('country')!
      .valueChanges.pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(country => this.onCountryChange(country));

    this.form
      .get('issue_date')!
      .valueChanges.pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => {
        if (this.hasAutoExpiryLogic) this.applyExpiryFromStart();
      });
  }

  get isRovType(): boolean {
    return this.selectedDocType === 'ROV';
  }

  get selectedCountry(): string {
    return this.form.get('country')?.value || HOME_VIGNETTE_COUNTRY;
  }

  get isForeignVignetteSelected(): boolean {
    return this.isRovType && this.selectedCountry !== HOME_VIGNETTE_COUNTRY;
  }

  /**
   * A vignette's state, derived from the period entered — shown as a single
   * icon next to "Validity" instead of a status the user has to pick. A travel
   * vignette never warns: running out is the plan, so past its end it's "ended".
   */
  get vignetteValidity(): {
    state: string;
    icon: string;
    labelKey: string;
    params: Record<string, unknown>;
  } | null {
    if (!this.isRovType) return null;
    const start = this.form.get('issue_date')?.value as string | null;
    const end = this.form.get('expiry_date')?.value as string | null;
    if (!start || !end) return null;

    const today = this.formatDate(new Date());
    if (start > today) {
      return {
        state: 'upcoming',
        icon: 'time-outline',
        labelKey: 'documents.vignette.validity.upcoming',
        params: { date: formatDate(start) },
      };
    }
    const { status, daysLeft } = calcDocStatus(end, start);
    const foreign = this.isForeignVignetteSelected;
    if (status === 'expired') {
      return foreign
        ? {
            state: 'ended',
            icon: 'checkmark-done-outline',
            labelKey: 'documents.vignette.validity.ended',
            params: { date: formatDate(end) },
          }
        : {
            state: 'expired',
            icon: 'alert-circle-outline',
            labelKey: 'documents.vignette.validity.expired',
            params: { date: formatDate(end) },
          };
    }
    if (status === 'expiring' && !foreign) {
      return {
        state: 'expiring',
        icon: 'warning-outline',
        labelKey: 'documents.vignette.validity.expiring',
        params: { days: daysLeft },
      };
    }
    return {
      state: 'valid',
      icon: 'checkmark-circle-outline',
      labelKey: 'documents.vignette.validity.valid',
      params: { days: daysLeft },
    };
  }

  /** Quick-pick periods for the chosen foreign vignette country (none for RO). */
  get vignetteDurations(): readonly VignetteDuration[] {
    return this.isForeignVignetteSelected
      ? (vignetteCountryConfig(this.selectedCountry)?.durations ?? [])
      : [];
  }

  /** A chip reads as selected only while the dates still match it — a hand-edited end date un-selects it. */
  isDurationActive(duration: VignetteDuration): boolean {
    const start = this.form.get('issue_date')?.value as string | null;
    const end = this.form.get('expiry_date')?.value as string | null;
    return !!start && !!end && vignetteExpiryFor(start, duration) === end;
  }

  selectDuration(duration: VignetteDuration): void {
    this.selectedDurationKey = duration.key;
    this.applyExpiryFromStart();
  }

  private onCountryChange(country: string | null): void {
    if (!this.isRovType) return;
    const cfg = vignetteCountryConfig(country);
    this.selectedDurationKey =
      country && country !== HOME_VIGNETTE_COUNTRY
        ? (cfg?.defaultDuration ?? cfg?.durations[0]?.key ?? null)
        : null;
    this.applyExpiryFromStart();
  }

  private get selectedDuration(): VignetteDuration | undefined {
    return this.vignetteDurations.find(d => d.key === this.selectedDurationKey);
  }

  get isItpType(): boolean {
    return this.selectedDocType === 'ITP';
  }

  get hasAutoExpiryLogic(): boolean {
    return ['ITP', 'RCA', 'CASCO', 'ROV'].includes(this.selectedDocType ?? '');
  }

  get isOtherType(): boolean {
    return this.selectedDocType === OTHER_DOCUMENT_TYPE;
  }

  /** Office/text files are offered until a type that can't take them is chosen. */
  get fileAccept(): string {
    return !this.selectedDocType || this.isOtherType ? OTHER_FILE_ACCEPT : BASE_FILE_ACCEPT;
  }

  get showNoExpiryCheckbox(): boolean {
    return !!this.selectedDocType && !this.hasAutoExpiryLogic;
  }

  get providerLabelKey(): string {
    return this.isItpType
      ? 'documents.form.fields.itpStation'
      : 'documents.form.fields.provider';
  }

  get providerPlaceholderKey(): string {
    return this.isItpType
      ? 'documents.form.placeholders.itpStation'
      : 'documents.form.placeholders.provider';
  }

  /** The common currencies, plus the document's own if it was saved with another one (e.g. read from a scan). */
  get currencyOptions(): DropdownOption[] {
    const current = (
      this.form.get('currency')?.value as string | null
    )?.toUpperCase();
    const codes =
      current && !COMMON_CURRENCIES.includes(current)
        ? [...COMMON_CURRENCIES, current]
        : COMMON_CURRENCIES;
    return codes.map(code => ({ value: code, label: code }));
  }

  get selectedDocType(): string | null {
    return this.form.get('document_type')?.value ?? null;
  }

  showField(field: string): boolean {
    return docTypeFormFields(this.selectedDocType).includes(field);
  }

  get showAmountSection(): boolean {
    return this.showField('premium');
  }

  get showAdditionalDetailsSection(): boolean {
    return this.showField('policyholder') || this.showField('cnp_id');
  }

  get showPolicyFieldsSection(): boolean {
    return (
      this.showField('provider') ||
      this.showField('policy_series') ||
      this.showField('policy_number') ||
      this.showField('bonus_malus_class')
    );
  }

  /**
   * OTHER documents are named by the user and need no dates; the other types get
   * their validators back. Defaults only apply to a choice, not to a loaded document.
   */
  private _applyOtherTypeRules(type: string): void {
    const isOther = type === OTHER_DOCUMENT_TYPE;
    const wasOther = this._previousType === OTHER_DOCUMENT_TYPE;
    this._previousType = type;

    const title = this.form.get('title')!;
    title.setValidators(
      isOther ? [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)] : [],
    );
    title.updateValueAndValidity();
    const issueDate = this.form.get('issue_date')!;
    issueDate.setValidators(isOther ? [] : Validators.required);
    issueDate.updateValueAndValidity({ emitEvent: false });
    const car = this.form.get('car_id')!;
    car.setValidators(this.canOmitCar ? [] : Validators.required);
    car.updateValueAndValidity({ emitEvent: false });

    if (this._patching || isOther === wasOther) return;
    this._applyNoCarDefault();
    if (isOther) {
      this.extractionResult = null;
      this.extractionFailed = false;
      this.extractionServiceUnavailable = false;
      this.extractionQuotaMessage = null;
      if (!this.isEditMode && !issueDate.dirty) issueDate.setValue(null, { emitEvent: false });
    }
    this.form.patchValue({ no_expiry: isOther });
  }

  private onDocumentTypeChange(type: string | null): void {
    if (!type) return;
    this._applyOtherTypeRules(type);
    void this._applyFile();
    const visible = new Set(docTypeFormFields(type));
    for (const field of [
      'provider',
      'policy_series',
      'policy_number',
      'bonus_malus_class',
      'premium',
      'currency',
      'policyholder',
      'cnp_id',
    ]) {
      if (!visible.has(field)) this.form.get(field)!.reset(null);
    }
    // The supplier picker is only shown alongside `provider` (see the template) — reset with it.
    if (!visible.has('provider')) this.form.get('supplier_id')!.reset(null);
    if (visible.has('currency') && !this.isEditMode) {
      this.form.patchValue({ currency: this._defaultCurrency.defaultCurrency });
    }
    if (type !== 'ROV') {
      this.form.patchValue(
        { country: HOME_VIGNETTE_COUNTRY },
        { emitEvent: false },
      );
      this.selectedDurationKey = null;
    }
    if (this.hasAutoExpiryLogicFor(type)) {
      this.form.patchValue({ no_expiry: false, itp_two_years: false });
      this.toggleExpiryValidation(false);
      if (!this.isEditMode) this.applyDefaultDates(type);
    } else {
      this.form.patchValue({ itp_two_years: false });
    }
  }

  private formatDate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  private addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T00:00:00`);
    d.setDate(d.getDate() + days);
    return this.formatDate(d);
  }

  private addYears(dateStr: string, years: number): string {
    const d = new Date(`${dateStr}T00:00:00`);
    d.setFullYear(d.getFullYear() + years);
    return this.formatDate(d);
  }

  private calcExpiryFromStart(
    type: string,
    start: string,
    itpTwoYears: boolean,
  ): string {
    switch (type) {
      case 'ITP':
        return itpTwoYears ? this.addYears(start, 2) : this.addDays(start, 365);
      case 'ROV': {
        const duration = this.selectedDuration;
        return duration
          ? vignetteExpiryFor(start, duration)
          : this.addYears(start, 1);
      }
      case 'RCA':
      case 'CASCO':
        return this.addYears(start, 1);
      default:
        return start;
    }
  }

  private applyDefaultDates(type: string): void {
    const today = this.formatDate(new Date());
    const patch: Record<string, unknown> = {
      issue_date: today,
      expiry_date: this.calcExpiryFromStart(type, today, false),
      itp_two_years: false,
      no_expiry: false,
    };
    if (type === 'ITP') patch['currency'] = this._defaultCurrency.defaultCurrency;
    this.form.patchValue(patch, { emitEvent: false });
  }

  private applyExpiryFromStart(): void {
    const type = this.selectedDocType;
    const start = this.form.get('issue_date')?.value as string | null;
    if (!type || !start || !this.hasAutoExpiryLogic) return;
    const itpTwoYears =
      type === 'ITP' && (this.form.get('itp_two_years')?.value as boolean);
    this.form.patchValue(
      { expiry_date: this.calcExpiryFromStart(type, start, itpTwoYears) },
      { emitEvent: false },
    );
  }

  get supplierOptions(): DropdownOption[] {
    return [
      {
        value: 0,
        label: this._transloco.translate('documents.form.fields.noSupplier'),
      },
      ...this.suppliers.map(s => ({
        value: s.id,
        label: `${s.name} (${this._transloco.translate('supplier.type.' + s.type)})`,
      })),
    ];
  }

  /** Only an OTHER document can be left without a car, and only in personal context. */
  private get canOmitCar(): boolean {
    return this.isOtherType && !this.sessionContext.isBusiness();
  }

  get carOptions(): DropdownOption[] {
    const cars = this.selectableCars.map(car => ({
      value: car.id,
      label: `${car.make} ${car.model} · ${car.license_plate}`,
    }));
    return this.canOmitCar
      ? [{ value: NO_CAR, label: this._transloco.translate('documents.noCar') }, ...cars]
      : cars;
  }

  get selectableCars(): CarDto[] {
    const selectedCarId = this.form?.get('car_id')?.value;
    return this.cars.filter(
      c =>
        (c.status !== 'SOLD' && !this._viewerCarIds.has(c.id)) ||
        c.id === selectedCarId,
    );
  }

  /** Ids of cars shared with the user as VIEWER (read-only) — not offered when adding. */
  private _viewerCarIds = new Set<number>();
  private readonly _prefs = inject(NavigationPreferencesService);

  /** An OTHER document starts without a car, unless a car was picked or the list was filtered to one. */
  private _applyNoCarDefault(): void {
    const ctrl = this.form.get('car_id')!;
    if (this.canOmitCar) {
      const preferred = this._route.snapshot.queryParamMap.get('preferCarId');
      if (!this.editDoc && !this.lockedCarId && !ctrl.dirty && !preferred) ctrl.setValue(NO_CAR);
    } else if (ctrl.value === NO_CAR) {
      ctrl.setValue(null);
      this._applyDefaultCar();
    }
  }

  /**
   * Adding without a fixed car: preselect the first selectable of `?preferCarId=` (the list's car
   * filter; unlike `?carId=` it doesn't lock), the ongoing trip's car, the favorite; else the first one.
   */
  private _applyDefaultCar(): void {
    const ctrl = this.form.get('car_id');
    if (this.editDoc || this.lockedCarId || !ctrl || ctrl.value != null) return;
    const ids = this.selectableCars.map(c => c.id);
    const preferred = Number(this._route.snapshot.queryParamMap.get('preferCarId'));
    const def = pickAddCarId([preferred, this._prefs.defaultAddCarId(), this._prefs.favoriteCarId()], ids);
    if (def != null) ctrl.setValue(def);
  }

  onSupplierChange(value: string | number): void {
    this.form.get('supplier_id')!.setValue(Number(value) || null);
  }

  ngOnInit(): void {
    // Suppliers are business-only: in personal the picker is hidden and GET /supplier would 403.
    if (this.sessionContext.isBusiness()) {
      this.featureService
        .isEnabled$('supplier')
        .pipe(switchMap(on => (on ? this._supplierApi.getAll() : EMPTY)))
        .subscribe({
          next: suppliers => {
            this.suppliers = suppliers.filter(s => s.is_active);
          },
          error: () => {},
        });
    }

    const id = this._route.snapshot.paramMap.get('id');
    const preselectedCarId = this._route.snapshot.queryParamMap.get('carId');
    if (preselectedCarId) {
      this.lockedCarId = Number(preselectedCarId);
      this.form.get('car_id')!.disable();
    }

    this._bootstrapFacade.sharedCars$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(shared => {
      this._viewerCarIds = new Set(shared.filter(e => e.role === 'VIEWER').map(e => e.car.id));
    });

    combineLatest([this._facade.cars$, this._facade.documents$])
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(([cars, docs]) => {
        const wasPristine = !this._initialSignature || !this.hasUnsavedChanges();
        this.cars = cars;
        this.docs = docs;
        if (!id) this._applyDefaultCar();
        if (id && !this.editDoc) {
          const found = docs.find(d => d.id === Number(id));
          if (found) {
            this.editDoc = found;
            this.patchForm(found);
          }
        } else if (this.lockedCarId && !this.form.get('car_id')?.value) {
          const car = cars.find(c => c.id === this.lockedCarId);
          if (car) this.form.patchValue({ car_id: car.id });
        }
        this._pushHeaderTitle();
        // Defaults / the loaded document arrive asynchronously: they are the baseline, not edits.
        if (wasPristine) this._initialSignature = this._stateSignature();
      });

    this._facade.submitting$
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(s => (this.submitting = s));

    this._facade.loadAll();
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    this._viewActive = true;
    this._allowLeave = false;
    this._headerActions.set(this._headerActionsTpl);
    this._headerActions.setStart(this._headerStartActionsTpl);
    this._pushHeaderTitle();
  }

  ionViewWillLeave(): void {
    this._viewActive = false;
    this._headerActions.clear();
    this._headerActions.clearTitle();
  }

  private _pushHeaderTitle(): void {
    if (!this._viewActive) return;
    this._headerActions.setTitle(this.pageTitle);
  }

  get breadcrumbItems(): BreadcrumbItem[] {
    return [
      {
        label: this._transloco.translate('documents.title'),
        action: () => this.cancel(),
      },
      { label: this.pageTitle },
    ];
  }

  private patchForm(doc: DocumentDto): void {
    this.existingFileName = doc.file_name ?? null;
    const issueDate = doc.issue_date ? doc.issue_date.slice(0, 10) : null;
    const expiryDate = doc.expiry_date ? doc.expiry_date.slice(0, 10) : null;
    const itpTwoYears =
      doc.document_type === 'ITP' && issueDate && expiryDate
        ? expiryDate === this.addYears(issueDate, 2)
        : false;

    // Set silently and first: the country's own change handler would otherwise
    // recompute the expiry date the patch below is about to restore.
    this.form.patchValue(
      { country: vignetteCountryOf(doc) ?? HOME_VIGNETTE_COUNTRY },
      { emitEvent: false },
    );
    this._patching = true;
    this.form.patchValue({
      document_type: doc.document_type,
      title: doc.title ?? null,
      notes: doc.notes ?? null,
      car_id: doc.car_id ?? NO_CAR,
      provider: doc.provider ?? null,
      policy_series: doc.policy_series ?? null,
      policy_number: doc.policy_number ?? null,
      status: doc.status ?? 'Active',
      issue_date: issueDate,
      expiry_date: expiryDate,
      no_expiry:
        !this.hasAutoExpiryLogicFor(doc.document_type) && !doc.expiry_date,
      itp_two_years: itpTwoYears,
      premium: doc.premium ?? null,
      currency: doc.currency?.toUpperCase() ?? DEFAULT_CURRENCY,
      bonus_malus_class: doc.bonus_malus_class ?? null,
      policyholder: doc.policyholder ?? null,
      cnp_id: doc.cnp_id ?? null,
      supplier_id: (doc as WithSupplierId<DocumentDto>).supplier_id ?? null,
    });
    this._patching = false;
    this.selectedDurationKey =
      issueDate && expiryDate
        ? (this.vignetteDurations.find(
            d => vignetteExpiryFor(issueDate, d) === expiryDate,
          )?.key ?? null)
        : null;
    this.toggleExpiryValidation(
      !this.hasAutoExpiryLogicFor(doc.document_type) && !doc.expiry_date,
    );
  }

  private hasAutoExpiryLogicFor(type: string | null | undefined): boolean {
    return !!type && ['ITP', 'RCA', 'CASCO', 'ROV'].includes(type);
  }

  private toggleExpiryValidation(noExpiry: boolean): void {
    const ctrl = this.form.get('expiry_date')!;
    if (noExpiry) {
      ctrl.setValue(null);
      ctrl.disable();
      ctrl.clearValidators();
    } else {
      ctrl.enable();
      ctrl.setValidators(Validators.required);
    }
    ctrl.updateValueAndValidity();
  }

  async save(): Promise<void> {
    if (!revealInvalidFields(this.form, this._elRef)) return;
    if (this.preparingFile) return;
    // A file is what an OTHER document is for; on edit the attached one counts.
    if (this.isOtherType && !this.selectedFile && !this.existingFileName) {
      this.fileError = 'documents.form.file.required';
    }
    if (this.fileError) return;
    const v = this.form.getRawValue();
    const isOther = v.document_type === OTHER_DOCUMENT_TYPE;
    // An OTHER document's dates are optional, so clearing one must reach the server.
    const noDate = (isOther && this.isEditMode ? null : undefined) as string | undefined;
    const dto = {
      document_type: v.document_type as string,
      title: isOther ? (v.title as string).trim() : undefined,
      notes: isOther ? ((v.notes as string | null)?.trim() ?? '') : undefined,
      // NO_CAR (OTHER only) goes to the server as null.
      car_id: Number(v.car_id) || null,
      provider: v.provider || undefined,
      policy_series: v.policy_series || undefined,
      policy_number: v.policy_number || undefined,
      // Vignettes carry no user-picked status — it's derived from the period.
      status: v.document_type === 'ROV' ? undefined : v.status || undefined,
      issue_date: v.issue_date || noDate,
      expiry_date: v.no_expiry ? noDate : v.expiry_date || noDate,
      premium:
        v.premium != null && v.premium !== '' ? Number(v.premium) : undefined,
      currency: v.currency || undefined,
      bonus_malus_class: v.bonus_malus_class || undefined,
      policyholder: v.policyholder || undefined,
      cnp_id: v.cnp_id || undefined,
      is_active: undefined as boolean | undefined,
      country:
        v.document_type === 'ROV'
          ? ((v.country || HOME_VIGNETTE_COUNTRY) as string)
          : null,
      supplier_id: v.supplier_id ? Number(v.supplier_id) : null,
    };

    let deactivateIds: number[] = [];
    if (this.hasAutoExpiryLogic && dto.issue_date && dto.expiry_date) {
      const overlapping = this.findOverlapping(
        dto.car_id!,
        dto.document_type,
        dto.country,
        dto.issue_date,
        dto.expiry_date,
      );
      if (overlapping.length) {
        const decision = await this.confirmOverlap(overlapping);
        if (!decision) return;
        dto.is_active = decision.newIsActive;
        deactivateIds = decision.deactivateIds;
      }
    }

    const op$ = this.isEditMode
      ? this._facade.updateDocument(this.editDoc!.id, dto)
      : this._facade.createDocument(dto);

    op$.pipe(take(1)).subscribe({
      next: () => {
        const after$: Observable<unknown> = deactivateIds.length
          ? forkJoin(
              deactivateIds.map(id => this._facade.deactivateDocument(id)),
            )
          : of(null);
        after$.pipe(take(1)).subscribe(() => {
          this._bootstrapFacade.forceRefresh();
          this.finishSave();
        });
      },
      error: () => {},
    });
  }

  private finishSave(): void {
    this._allowLeave = true;
    const savedId = this.isEditMode
      ? this.editDoc!.id
      : this._facade.getLastSavedId();
    if (this.selectedFile && savedId) {
      this.uploading = true;
      this._upload
        .uploadFile(this.selectedFile, 'document', savedId)
        .pipe(take(1))
        .subscribe({
          // Refresh again: the save above already refreshed bootstrap, but the
          // file is attached by this later request — without a second pass the
          // cached document keeps its empty file_url and the list shows no clip
          // until the bootstrap TTL expires.
          next: () => {
            this.uploading = false;
            this._bootstrapFacade.forceRefresh();
            this._navHistory.back();
          },
          // The document itself is already saved — only the file didn't make
          // it. Say so instead of leaving the user thinking it was attached.
          error: () => {
            this.uploading = false;
            void this._showUploadError();
            this._navHistory.back();
          },
        });
    } else {
      this._navHistory.back();
    }
  }

  private async _showUploadError(): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('documents.form.uploadFailed'),
      duration: 4000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }

  /** Edit mode: opens the file already attached to this document. */
  openExistingFile(): void {
    if (!this.editDoc) return;
    this._documentFile
      .open(this.editDoc.id)
      .pipe(take(1), takeUntilDestroyed(this._destroyRef))
      .subscribe({ error: () => void this._showFileUnavailable() });
  }

  private async _showFileUnavailable(): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('documents.detail.fileUnavailable'),
      duration: 3000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }

  // Vignettes only clash within the same country: a Hungarian one alongside the
  // Romanian one is two valid documents, not a renewal of one another.
  private findOverlapping(
    carId: number,
    type: string,
    country: string | null,
    issueDate: string,
    expiryDate: string,
  ): DocumentDto[] {
    const newStart = new Date(issueDate).getTime();
    const newEnd = new Date(expiryDate).getTime();
    return this.docs.filter(
      d =>
        d.car_id === carId &&
        d.document_type === type &&
        (type !== 'ROV' || vignetteCountryOf(d) === country) &&
        d.id !== this.editDoc?.id &&
        !!d.issue_date &&
        !!d.expiry_date &&
        new Date(d.issue_date).getTime() <= newEnd &&
        new Date(d.expiry_date).getTime() >= newStart,
    );
  }

  private overlapDocLabel(d: DocumentDto): string {
    const range = `${formatDate(d.issue_date)} – ${formatDate(d.expiry_date)}`;
    return d.provider ? `${d.provider} (${range})` : range;
  }

  private escapeHtml(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private async confirmOverlap(
    overlapping: DocumentDto[],
  ): Promise<{ newIsActive: boolean; deactivateIds: number[] } | null> {
    const typeLabel =
      this._transloco.translate(
        docLabelKey({
          document_type: this.selectedDocType!,
          country: this.selectedCountry,
        }),
      ) +
      (this.isRovType
        ? ` (${this._transloco.translate(countryNameKey(this.selectedCountry))})`
        : '');
    const periodLabel = overlapping
      .map(d => this.overlapDocLabel(d))
      .join(', ');
    const periodHtml = `<span style="color: var(--ion-color-warning, #f4a124); font-weight: 600;">${this.escapeHtml(periodLabel)}</span>`;

    const continueAnyway = await new Promise<boolean>(async resolve => {
      const alert = await this._alertCtrl.create({
        header: this._transloco.translate('documents.form.overlapAlert.header'),
        message: new IonicSafeString(
          this._transloco.translate('documents.form.overlapAlert.message', {
            type: typeLabel,
            period: periodHtml,
          }),
        ),
        buttons: [
          {
            text: this._transloco.translate(
              'documents.form.overlapAlert.cancel',
            ),
            role: 'cancel',
            handler: () => resolve(false),
          },
          {
            text: this._transloco.translate(
              'documents.form.overlapAlert.continue',
            ),
            role: 'confirm',
            handler: () => resolve(true),
          },
        ],
      });
      await alert.present();
    });
    if (!continueAnyway) return null;

    const inputs = [
      ...overlapping.map(d => ({
        type: 'radio' as const,
        label: this.overlapDocLabel(d),
        value: String(d.id),
        checked: false,
      })),
      {
        type: 'radio' as const,
        label: this._transloco.translate(
          'documents.form.overlapAlert.newDocument',
        ),
        value: 'new',
        checked: true,
      },
    ];
    const choice = await new Promise<string>(async resolve => {
      const alert = await this._alertCtrl.create({
        header: this._transloco.translate(
          'documents.form.overlapAlert.chooseActiveHeader',
        ),
        inputs,
        buttons: [
          {
            text: this._transloco.translate(
              'documents.form.overlapAlert.confirm',
            ),
            role: 'confirm',
            handler: (value: string) => resolve(value),
          },
        ],
      });
      await alert.present();
    });

    if (choice === 'new') {
      return { newIsActive: true, deactivateIds: overlapping.map(d => d.id) };
    }
    const keepId = Number(choice);
    return {
      newIsActive: false,
      deactivateIds: overlapping.filter(d => d.id !== keepId).map(d => d.id),
    };
  }

  cancel(): void {
    this._navHistory.back();
  }

  /** Everything the user can enter, serialized — compared against the baseline snapshot. */
  private _stateSignature(): string {
    const f = this.selectedFile;
    return JSON.stringify({
      form: this.form.getRawValue(),
      file: f ? [f.name, f.size, f.lastModified] : null,
    });
  }

  hasUnsavedChanges(): boolean {
    if (this._allowLeave || !this.form) return false;
    try {
      return this._stateSignature() !== this._initialSignature;
    } catch {
      // Dirty detection must never trap the user in the form.
      return false;
    }
  }

  /** Route guard hook (unsavedChangesGuard): true = leave, confirming first when there are unsaved changes. */
  async canDeactivate(): Promise<boolean> {
    if (!this.hasUnsavedChanges()) return true;
    const leave = await this._unsaved.confirmDiscard('shared.unsavedChanges');
    if (leave) this._allowLeave = true;
    return leave;
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  // ── File handling ─────────────────────────────────────────────────

  onFilesSelected(files: File[]): void {
    if (files.length) void this.setFile(files[0]);
  }

  removeFile(): void {
    this._pickedFile = null;
    this.selectedFile = null;
    this.fileError = null;
    this.preparingFile = false;
    this._fileRun++;
    this.extractionResult = null;
    this.extractionFailed = false;
    this.extractionServiceUnavailable = false;
    this.extractionQuotaMessage = null;
  }

  private async setFile(picked: File): Promise<void> {
    const file = withDocumentMimeType(picked);
    this._pickedFile = file;
    this.selectedFile = file;
    this.extractionResult = null;
    this.extractionFailed = false;
    this.extractionServiceUnavailable = false;
    this.extractionQuotaMessage = null;

    // An Office/text file can only be an OTHER document.
    if (!this.selectedDocType && isAttachmentOnlyFile(file.name)) {
      this.form.get('document_type')!.setValue(OTHER_DOCUMENT_TYPE);
    } else {
      await this._applyFile();
    }

    // Only run extraction in add mode, on formats the backend can read (PDF or a document photo).
    // Never for OTHER: there is nothing to read out of it and it would use up the AI quota.
    if (this.isEditMode || this.isOtherType || !EXTRACTABLE_MIME_TYPES.has(file.type)) return;

    this.extracting = true;
    const isImage = file.type !== 'application/pdf';
    // Smaller/lower-quality than the car-photo resize (1920/0.8) — this copy is only sent
    // to the AI extraction endpoint, not stored, so favour a faster upload over image fidelity.
    (isImage ? resizeImage(file, 1600, 0.7) : Promise.resolve(file)).then(
      extractFile => {
        this._extractionService
          .extract(extractFile)
          .pipe(take(1))
          .subscribe({
            next: result => {
              this.extracting = false;
              // The user may have switched to OTHER while the scan was running.
              if (this.isOtherType) return;
              this.extractionResult = result;
              if (result.detected) this.applyExtraction(result);
              this._aiQuota.checkWarning();
            },
            error: (err: HttpErrorResponse) => {
              this.extracting = false;
              if (this.isOtherType) return;
              this.extractionFailed = true;
              this.extractionServiceUnavailable = err?.status === 503;
              this.extractionQuotaMessage = this._aiQuota.isQuotaError(err)
                ? this._aiQuota.messageFor(err)
                : null;
            },
          });
      },
    );
  }

  /**
   * Checks the picked file against the chosen type (run again when the type changes).
   * Phone photos are often over the OTHER limit, so images are shrunk before judging.
   */
  private async _applyFile(): Promise<void> {
    const run = ++this._fileRun;
    const type = this.selectedDocType;
    const isOther = type === OTHER_DOCUMENT_TYPE;
    let file = this._pickedFile;
    this.fileError = null;
    this.preparingFile = false;
    this.selectedFile = file;

    if (!file) {
      const attachedSize = this.editDoc?.file_size ?? 0;
      if (isOther && attachedSize > MAX_OTHER_FILE_SIZE) {
        this.fileError = 'documents.form.file.tooLarge';
      }
      return;
    }
    if (type && !isSupportedDocumentFile(file, type)) {
      this.fileError = 'documents.form.file.unsupported';
      return;
    }
    if (!isOther || file.size <= MAX_OTHER_FILE_SIZE) return;

    if (file.type.startsWith('image/')) {
      this.preparingFile = true;
      const resized = await resizeImage(file, 2560, 0.85);
      if (run !== this._fileRun) return;
      this.preparingFile = false;
      if (resized !== file && resized.type === 'image/jpeg') {
        file = new File([resized], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
        this.selectedFile = file;
      }
    }
    if (file.size > MAX_OTHER_FILE_SIZE) this.fileError = 'documents.form.file.tooLarge';
  }

  private applyExtraction(result: ExtractionResultDto): void {
    const f = result.fields;
    const patch: Record<string, unknown> = {};

    if (result.document_type) {
      const knownType = this.docTypes.find(
        t => t.value === result.document_type && t.value !== OTHER_DOCUMENT_TYPE,
      );
      if (knownType) patch['document_type'] = knownType.value;
    }
    if (f.insurer_name) patch['provider'] = f.insurer_name;
    if (f.policy_series) patch['policy_series'] = f.policy_series;
    if (f.policy_number) patch['policy_number'] = f.policy_number;
    if (f.policyholder_name) patch['policyholder'] = f.policyholder_name;
    if (f.owner_cnp) patch['cnp_id'] = f.owner_cnp;
    if (f.premium) patch['premium'] = Number(f.premium);
    if (f.currency) patch['currency'] = f.currency.trim().toUpperCase();
    else if (f.premium) patch['currency'] = this._defaultCurrency.defaultCurrency;
    if (f.bonus_malus_class) patch['bonus_malus_class'] = f.bonus_malus_class;
    const extractedCountry = f.vignette_country?.trim().toUpperCase();
    if (
      (patch['document_type'] ?? this.selectedDocType) === 'ROV' &&
      extractedCountry &&
      /^[A-Z]{2}$/.test(extractedCountry)
    ) {
      patch['country'] = extractedCountry;
    }

    const validFrom = f.valid_from ?? f.issue_date;
    if (validFrom) patch['issue_date'] = validFrom.slice(0, 10);

    if (f.valid_until) {
      patch['expiry_date'] = f.valid_until.slice(0, 10);
      patch['no_expiry'] = false;
      const docType = (patch['document_type'] ?? result.document_type) as
        string | undefined;
      const start = patch['issue_date'] as string | undefined;
      if (docType === 'ITP' && start) {
        patch['itp_two_years'] =
          f.valid_until.slice(0, 10) === this.addYears(start.slice(0, 10), 2);
      }
    }

    // The favorite-car default is only a preselection: a scan may still pick the car it recognises.
    const carCtrl = this.form.get('car_id');
    if (!carCtrl?.value || (!carCtrl.dirty && !this.lockedCarId)) {
      const matchedCar = this.findCarFromExtraction(f.plate_number, f.vin);
      if (matchedCar) patch['car_id'] = matchedCar.id;
    }

    this.form.patchValue(patch, { emitEvent: false });
    if (patch['no_expiry'] === false) this.toggleExpiryValidation(false);
    if (patch['country']) {
      const expiry = this.form.get('expiry_date')?.value as string | null;
      const start = this.form.get('issue_date')?.value as string | null;
      if (f.valid_until) {
        // Dates came from the document itself — just light up the chip they match, if any.
        this.selectedDurationKey =
          start && expiry
            ? (this.vignetteDurations.find(
                d => vignetteExpiryFor(start, d) === expiry,
              )?.key ?? null)
            : null;
      } else {
        this.onCountryChange(patch['country'] as string);
      }
    }
  }

  private findCarFromExtraction(
    plate?: string,
    vin?: string,
  ): CarDto | undefined {
    if (plate) {
      const normalised = plate.replace(/\s/g, '').toUpperCase();
      const byPlate = this.cars.find(
        c => c.license_plate?.replace(/\s/g, '').toUpperCase() === normalised,
      );
      if (byPlate) return byPlate;
    }
    if (vin) {
      const normalisedVin = vin.replace(/\s/g, '').toUpperCase();
      return this.cars.find(
        c => c.vin?.replace(/\s/g, '').toUpperCase() === normalisedVin,
      );
    }
    return undefined;
  }

  get fileSizeLabel(): string {
    if (!this.selectedFile) return '';
    const b = this.selectedFile.size;
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  get extractionBannerMod(): string {
    if (!this.extractionResult) return 'neutral';
    if (!this.extractionResult.detected) return 'neutral';
    return this.extractionResult.confidence === 'high' ? 'info' : 'caution';
  }

  get extractionBannerIcon(): string {
    if (this.extractionFailed || !this.extractionResult?.detected)
      return 'warning-outline';
    return this.extractionResult.confidence === 'high'
      ? 'checkmark-circle-outline'
      : 'information-circle-outline';
  }

  get extractionBannerTitle(): string {
    if (this.extractionQuotaMessage)
      return this._transloco.translate('aiQuota.title');
    if (this.extractionServiceUnavailable)
      return this._transloco.translate(
        'documents.form.extraction.serviceUnavailableTitle',
      );
    if (this.extractionFailed)
      return this._transloco.translate('documents.form.extraction.failedTitle');
    if (!this.extractionResult) return '';
    if (!this.extractionResult.detected)
      return this._transloco.translate(
        'documents.form.extraction.notRecognisedTitle',
      );
    return this._transloco.translate(
      this.extractionResult.confidence === 'high'
        ? 'documents.form.extraction.highConfidenceTitle'
        : 'documents.form.extraction.lowConfidenceTitle',
    );
  }

  get extractionBannerDesc(): string {
    if (this.extractionQuotaMessage) return this.extractionQuotaMessage;
    if (this.extractionServiceUnavailable)
      return this._transloco.translate(
        'documents.form.extraction.serviceUnavailableDesc',
      );
    if (this.extractionFailed)
      return this._transloco.translate('documents.form.extraction.failedDesc');
    if (!this.extractionResult) return '';
    if (!this.extractionResult.detected)
      return this._transloco.translate(
        'documents.form.extraction.notRecognisedDesc',
      );
    return this._transloco.translate(
      this.extractionResult.confidence === 'high'
        ? 'documents.form.extraction.highConfidenceDesc'
        : 'documents.form.extraction.lowConfidenceDesc',
    );
  }
}
