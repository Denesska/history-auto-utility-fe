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
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  checkmarkCircleOutline,
  checkmarkOutline,
  closeOutline,
  linkOutline,
  locateOutline,
  locationOutline,
  speedometerOutline,
  star,
  starOutline,
  triangleOutline,
} from 'ionicons/icons';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';
import { GeolocationService, GeoFailReason } from '@hau/core/device/geolocation.service';
import { ContextFile, UploadService } from '@hau/core/upload/upload.service';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import {
  ImageSourcePickerComponent,
  ImageSourceSelection,
} from '@hau/shared/component/image-source-picker/image-source-picker.component';
import { PlaceFieldComponent } from '@hau/shared/component/place-field/place-field.component';
import { GeoBias, PlaceValue } from '@hau/core/geo/geo.model';
import { shrinkImageIfLarge } from '@hau/shared/utils/image-resize.util';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { TRIP_CATEGORY_CONFIG, TripCategoryConfig } from '../trip-categories.config';
import { Trip, TripExpense, TripLocationSource, TripMoment, TripMomentPayload, TripPhoto } from '../trips.model';
import { QuickChip, QuickChipsComponent } from '@hau/shared/component/quick-chips/quick-chips.component';
import { TripDraftRestore, TripDraftService } from '../trip-draft.service';
import { TripsService } from '../trips.service';
import { isNetworkError, TripOutboxService, UnsentPhoto } from '../trip-outbox.service';
import { OfflineScope } from '@hau/core/offline/offline-scope';
import {
  catchUpDay,
  formatAltitude,
  formatMoney,
  formatSpeed,
  hasSnapshotData,
  lastTripLocation,
  lastTripPlace,
  formatTripDay,
  nowTimeString,
  readPhotoMeta,
  toIsoWithOptionalTime,
  todayIsoDay,
} from '../trips.util';

interface StagedPhoto {
  file: File;
  previewUrl: string;
}

interface ExistingPhoto {
  file: ContextFile;
  url: string | null;
  /** Small WebP from the trip's photo list, when the server has one. */
  thumbUrl?: string;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** A photo upload of a new entry with no answer after this long is left to the outbox. */
const UPLOAD_GIVE_UP_MS = 60_000;

/**
 * Add / edit a trip memory (note and/or 1-5 rating + photos + time + place, optionally linked to an
 * expense) in a full-screen panel (same mechanism as `TripExpensePanelComponent`).
 *
 * Usage: `@if (open) { <app-trip-moment-panel [trip]="trip" [moment]="editing" [expense]="linked" (closed)="..." (saved)="..."> }`.
 * `moment = null` adds one; `expense` is the expense a new memory is attached to (edit mode derives it from
 * `moment.expense_id`). It saves and uploads photos through the services itself;
 * `saved` carries the server's moment.
 */
@Component({
  selector: 'app-trip-moment-panel',
  templateUrl: 'trip-moment-panel.component.html',
  styleUrls: ['./trip-moment-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    IonIcon,
    IonSpinner,
    TranslocoPipe,
    FullscreenPanelComponent,
    FormFieldComponent,
    DropdownComponent,
    ImageSourcePickerComponent,
    QuickChipsComponent,
    PlaceFieldComponent,
  ],
})
export class TripMomentPanelComponent implements OnInit, OnDestroy {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _tripsService = inject(TripsService);
  private readonly _upload = inject(UploadService);
  private readonly _geo = inject(GeolocationService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _drafts = inject(TripDraftService);
  private readonly _outbox = inject(TripOutboxService);
  /** Native creates: sent with every save attempt of this form, so a repeat never adds a second entry. */
  private _clientId = this._outbox.newClientId();
  private _scope: OfflineScope | null = null;

  protected readonly InputType = InputType;

  @Input({ required: true }) trip!: Trip;
  /** Existing moment to edit; `null` adds a new one. */
  @Input() moment: TripMoment | null = null;
  /** The expense a new memory is added from (add mode); in edit mode it is derived from `moment.expense_id`. */
  @Input() expense: TripExpense | null = null;

  /** Form state rescued from a page reload (see `TripDraftService`); prefills the panel instead of the defaults. */
  @Input() restore: TripDraftRestore | null = null;

  /** The trip's memory photos (`GET trip/:id/photos`); lets existing tiles use the small `thumb_url`. */
  @Input() photos: TripPhoto[] = [];

  @Output() readonly closed = new EventEmitter<void>();
  /** No signal: stored on the phone to be sent later; the parent closes the panel. */
  @Output() readonly queued = new EventEmitter<void>();
  @Output() readonly saved = new EventEmitter<TripMoment>();
  /** The memory is saved but some photos did not upload: the panel stays open (now editing it) so the parent only refreshes. */
  @Output() readonly savedKeepOpen = new EventEmitter<TripMoment>();

  readonly submitting = signal(false);
  readonly saveFailed = signal(false);
  /** The memory was saved but at least one photo did not upload (the failed ones stay staged for a retry). */
  readonly photosFailed = signal(false);
  /** "Draft restored" banner (the shared in-panel toast element). */
  readonly draftNotice = signal(false);
  private _draftTimer: ReturnType<typeof setTimeout> | undefined;
  /** True once the user did something worth keeping; `_draftOff` after the draft was discarded for good. */
  private _draftActive = false;
  private _draftOff = false;
  private readonly _flushDraft = (): void => {
    if (this._draftActive && document.visibilityState === 'hidden') this.persistDraftNow();
  };

  // ── Location ──
  readonly locating = signal(false);
  readonly locationFailed = signal(false);
  /** Why the explicit "use my current location" failed (explained under the place field). */
  readonly locateReason = signal<GeoFailReason | null>(null);
  private _latitude: number | null = null;
  private _longitude: number | null = null;
  private _countryCode: string | null = null;
  private _locationSource: TripLocationSource | null = null;

  // ── Photos ──
  readonly stagedPhotos = signal<StagedPhoto[]>([]);
  readonly existingPhotos = signal<ExistingPhoto[]>([]);
  private _removedFileIds: number[] = [];

  // ── Link to an expense + rating ──
  readonly linkedId = signal<number | null>(null);
  readonly rating = signal<number | null>(null);
  readonly stars = [1, 2, 3, 4, 5];
  /** True when "text or rating required" failed on save. */
  readonly emptyError = signal(false);
  /** Fields prefilled from a photo's EXIF ("From photo" tag) until the user edits them. */
  readonly fromPhoto = signal<{ date: boolean; time: boolean; place: boolean }>({ date: false, time: false, place: false });

  private _destroyed = false;

  readonly form = new FormGroup({
    text: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.maxLength(2000)],
    }),
    // Empty on purpose when adding a standalone memory: the user sets them (quick chips).
    date: new FormControl<string>('', { nonNullable: true, validators: [Validators.required] }),
    // Optional: empty = only the day is known (sent as 12:00 + happened_time_known=false).
    time: new FormControl<string>('', { nonNullable: true }),
    location_name: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
  });

  constructor() {
    addIcons({ checkmarkCircleOutline, checkmarkOutline, closeOutline, linkOutline, locateOutline, locationOutline, speedometerOutline, star, starOutline, triangleOutline });
  }

  get isEdit(): boolean {
    return this.moment !== null;
  }

  /** Add mode started from an expense: the link is fixed (no picker, no unlink). */
  get locked(): boolean {
    return !this.isEdit && this.expense !== null;
  }

  get linkedExpense(): TripExpense | null {
    const id = this.linkedId();
    return id === null ? null : (this.trip.expenses ?? []).find(e => e.id === id) ?? null;
  }

  get linkedCategory(): TripCategoryConfig | null {
    const e = this.linkedExpense;
    return e ? (TRIP_CATEGORY_CONFIG.find(c => c.value === e.category) ?? null) : null;
  }

  get showChip(): boolean {
    return this.linkedExpense !== null && (this.locked || this.isEdit);
  }

  get showPicker(): boolean {
    return !this.locked && !(this.isEdit && this.linkedExpense !== null) && (this.trip.expenses?.length ?? 0) > 0;
  }

  /** `ACCOMMODATION` / `FOOD` / `ACTIVITIES` have their own wording; everything else (and standalone) uses DEFAULT. */
  private get _promptKey(): string {
    const c = this.linkedExpense?.category;
    return c === 'ACCOMMODATION' || c === 'FOOD' || c === 'ACTIVITIES' ? c : 'DEFAULT';
  }

  get ratingPromptKey(): string {
    return this.linkedExpense ? `trips.moment.rating.prompt.${this._promptKey}` : 'trips.moment.rating.promptStandalone';
  }

  get textPlaceholderKey(): string {
    return this.linkedExpense
      ? `trips.moment.placeholders.linked.${this._promptKey}`
      : 'trips.moment.placeholders.comment';
  }

  expenseLabel(e: TripExpense): string {
    return `${formatTripDay(e.spent_at)} · ${e.description} · ${formatMoney(e.amount, e.currency)}`;
  }

  get expenseOptions(): DropdownOption[] {
    const list = [...(this.trip.expenses ?? [])].sort((a, b) => (b.spent_at > a.spent_at ? 1 : -1));
    return [
      { value: '', label: this._transloco.translate('trips.moment.link.none') },
      ...list.map(e => ({ value: e.id, label: this.expenseLabel(e) })),
    ];
  }

  get photoCount(): number {
    return this.stagedPhotos().length + this.existingPhotos().length;
  }

  /** Quick fills for date / time (add mode only). The "same day" chip shows up for finished / out-of-range trips. */
  get whenChips(): QuickChip[] {
    const chips: QuickChip[] = [
      { id: 'now', label: this._transloco.translate('trips.moment.when.now') },
      { id: 'today', label: this._transloco.translate('trips.moment.when.today') },
    ];
    const past = catchUpDay(this.trip);
    if (past) {
      const date = formatTripDay(past.day);
      chips.push({
        id: `day:${past.day}`,
        label: this._transloco.translate(
          `trips.expense.when.${past.fromExpense ? 'sameAsLastExpense' : 'lastDayOfTrip'}`,
          { date },
        ),
      });
    }
    return chips;
  }

  /** A Live snapshot (position + altitude and/or speed): valid without text, rating or photos. */
  get isSnapshot(): boolean {
    return !!this.moment && hasSnapshotData(this.moment) && this._latitude !== null && this._longitude !== null;
  }

  /** Read-only altitude / speed of a Live snapshot (they are not edited here and are left untouched on save). */
  get altitudeLabel(): string | null {
    return this.moment?.altitude_m != null ? formatAltitude(this.moment.altitude_m) : null;
  }

  get speedLabel(): string | null {
    return this.moment?.speed_kmh != null ? formatSpeed(this.moment.speed_kmh) : null;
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
    this.fromPhoto.update(v => ({ ...v, place: false }));
    this.form.controls.location_name.markAsDirty();
    this.form.markAsDirty();
    this._scheduleDraft();
  }

  get locationHint(): string | null {
    if (this.locating()) return this._transloco.translate('trips.moment.location.locating');
    if (this.locationFailed()) return this._transloco.translate('trips.moment.location.unavailable');
    return null;
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header — move the host to <body> (same as TripExpensePanelComponent).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);

    const m = this.moment;
    if (m) {
      this.linkedId.set(m.expense_id ?? null);
      this.rating.set(m.rating ?? null);
      const d = new Date(m.happened_at);
      this._latitude = m.latitude;
      this._longitude = m.longitude;
      this._countryCode = m.country_code;
      this._locationSource = m.location_source;
      this.form.patchValue(
        {
          text: m.text ?? '',
          date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
          time: m.happened_time_known === false ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`,
          location_name: m.location_name ?? '',
        },
        { emitEvent: false },
      );
      this._loadExistingPhotos(m.id);
    } else if (this.expense) {
      // Started from an expense: its time and place are the defaults, no GPS.
      this.linkedId.set(this.expense.id);
      this._applyExpenseDefaults(this.expense);
    }

    if (this.restore) this._applyRestore(this.restore);

    this.form.valueChanges.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => this._scheduleDraft());
    document.addEventListener('visibilitychange', this._flushDraft);
    window.addEventListener('pagehide', this._flushDraft);
    this.form.controls.text.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.emptyError.set(false));
    this.form.controls.date.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.fromPhoto.update(v => ({ ...v, date: false })));
    this.form.controls.time.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.fromPhoto.update(v => ({ ...v, time: false })));
  }

  ngOnDestroy(): void {
    this._destroyed = true;
    clearTimeout(this._draftTimer);
    document.removeEventListener('visibilitychange', this._flushDraft);
    window.removeEventListener('pagehide', this._flushDraft);
    this.stagedPhotos().forEach(p => URL.revokeObjectURL(p.previewUrl));
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  close(): void {
    this._discardDraft();
    this.closed.emit();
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

  // ── Link + rating ──────────────────────────────────────────────────

  /** Tapping the current star again clears the rating. */
  setRating(n: number): void {
    this.rating.set(this.rating() === n ? null : n);
    this.emptyError.set(false);
    this.form.markAsDirty();
    this._scheduleDraft();
  }

  onLinkChange(value: string | number | null): void {
    const id = value === '' || value === null ? null : Number(value);
    this.linkedId.set(id);
    const e = this.linkedExpense;
    // Adding: a freshly linked expense supplies time/place unless the user already set them.
    if (e && !this.isEdit) this._applyExpenseDefaults(e);
    this.form.markAsDirty();
    this._scheduleDraft();
  }

  unlink(): void {
    this.linkedId.set(null);
    this.form.markAsDirty();
    this._scheduleDraft();
  }

  private _applyExpenseDefaults(e: TripExpense): void {
    const f = this.form.controls;
    const d = new Date(e.spent_at);
    if (!f.date.dirty) f.date.setValue(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, { emitEvent: false });
    if (!f.time.dirty) f.time.setValue(e.spent_time_known === false ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`, { emitEvent: false });
    if (!f.location_name.dirty && (e.location_name || e.latitude !== null)) {
      f.location_name.setValue(e.location_name ?? '', { emitEvent: false });
      this._latitude = e.latitude;
      this._longitude = e.longitude;
      this._countryCode = e.country_code;
      this._locationSource = e.location_source;
    }
  }

  // ── Location ───────────────────────────────────────────────────────

  /** Reads the device position and reverse-geocodes it (button: may override a typed place and reports failures). */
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
            this._countryCode = geo.country_code;
            this._locationSource = 'gps';
          } else if (!this._locationSource) {
            this._locationSource = 'gps';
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

  onPhotosSelected(event: ImageSourceSelection): void {
    const added = event.files
      .filter(f => f.type.startsWith('image/'))
      .map(file => ({ file, previewUrl: URL.createObjectURL(file) }));
    this.stagedPhotos.update(list => [...list, ...added]);
    if (added.length) this.emptyError.set(false);
    this._stagedChanged();
    // EXIF is read from the originals first; only then are the staged files swapped for their shrunk copies
    // (smaller draft in IndexedDB, smaller upload). Saving earlier is fine: the upload shrinks again if needed.
    void this._prefillFromPhotos(added.map(p => p.file)).then(() => this._shrinkStaged(added));
  }

  private async _shrinkStaged(added: StagedPhoto[]): Promise<void> {
    let changed = false;
    for (const staged of added) {
      const small = await shrinkImageIfLarge(staged.file, 2560, 0.85);
      if (small === staged.file || this._destroyed) continue;
      const current = this.stagedPhotos();
      const idx = current.findIndex(p => p === staged);
      if (idx < 0) continue; // removed meanwhile
      const next = [...current];
      next[idx] = { file: small, previewUrl: staged.previewUrl };
      this.stagedPhotos.set(next);
      changed = true;
    }
    if (changed) this._stagedChanged();
  }

  /** The first photo with a capture time / GPS fills the still-empty date, time and place (never overwrites). */
  private async _prefillFromPhotos(files: File[]): Promise<void> {
    for (const file of files) {
      const meta = await readPhotoMeta(file);
      if (!meta || this._destroyed) continue;
      const f = this.form.controls;
      if (meta.date && !f.date.value && !f.date.dirty) {
        f.date.setValue(meta.date, { emitEvent: false });
        this.fromPhoto.update(v => ({ ...v, date: true }));
        if (meta.time && !f.time.value && !f.time.dirty) {
          f.time.setValue(meta.time, { emitEvent: false });
          this.fromPhoto.update(v => ({ ...v, time: true }));
        }
      }
      if (meta.lat !== null && meta.lng !== null && !f.location_name.value && !f.location_name.dirty && this._latitude === null) {
        this._latitude = meta.lat;
        this._longitude = meta.lng;
        this._locationSource = 'gps';
        this._tripsService
          .reverseGeocode(meta.lat, meta.lng)
          .pipe(takeUntilDestroyed(this._destroyRef))
          .subscribe({
            next: geo => {
              if (geo.location_name && !f.location_name.value && !f.location_name.dirty) {
                f.location_name.setValue(geo.location_name, { emitEvent: false });
                this._countryCode = geo.country_code;
                this.fromPhoto.update(v => ({ ...v, place: true }));
              }
            },
            error: () => undefined,
          });
      }
      break;
    }
  }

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

  private _loadExistingPhotos(momentId: number): void {
    this._upload
      .getFilesForContext('trip_moment', momentId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(files => {
        const thumbs = new Map(this.photos.filter(p => p.thumb_url).map(p => [p.id, p.thumb_url!]));
        const photos: ExistingPhoto[] = files.map(file => ({ file, url: null, thumbUrl: thumbs.get(file.fileId) }));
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
    if (this.submitting()) return;
    if (!revealInvalidFields(this.form, this._elRef)) return;
    // A memory needs a photo, a note, a rating or Live snapshot data pinned at a position.
    if (!this.form.controls.text.value.trim() && this.rating() === null && this.photoCount === 0 && !this.isSnapshot) {
      this.emptyError.set(true);
      return;
    }
    this.emptyError.set(false);

    const v = this.form.getRawValue();
    const place = v.location_name.trim();
    const when = toIsoWithOptionalTime(v.date, v.time);
    const payload: TripMomentPayload = {
      happened_at: when.iso,
      happened_time_known: when.timeKnown,
      text: v.text.trim() || null,
      expense_id: this.linkedId(),
      rating: this.rating(),
      location_name: place.slice(0, 200) || null,
      country_code: this._countryCode,
      latitude: this._latitude,
      longitude: this._longitude,
      location_source: place || this._latitude !== null ? this._locationSource : null,
    };

    this.submitting.set(true);
    this.saveFailed.set(false);
    this.photosFailed.set(false);
    const create = !this.moment;
    this._scope = this._outbox.scope();
    const request$ = this.moment
      ? this._tripsService.updateMoment(this.moment.id, payload)
      : this._outbox.firstTry(
          this._tripsService.addMoment(this.trip.id, { ...payload, ...(this._clientId ? { client_id: this._clientId } : {}) }),
        );
    request$.subscribe({
      next: saved => this._afterSave(saved, payload, create),
      error: async (err: unknown) => {
        if (create && this._outbox.enabled && isNetworkError(err)) {
          const photos = this.stagedPhotos().map(p => ({ file: p.file }));
          if (await this._queue(payload, photos)) return this.queued.emit();
        }
        this.submitting.set(false);
        this.saveFailed.set(true);
      },
    });
  }

  /**
   * The moment is saved: sync photos. A failed upload doesn't undo the save, but it must be seen: the panel stays
   * open in edit mode on the saved moment (so a retry updates it instead of adding a duplicate), the failed photos
   * stay staged, the ones that uploaded become existing photos, and the draft is kept.
   */
  private _afterSave(saved: TripMoment, payload: TripMomentPayload, created: boolean): void {
    const staged = this.stagedPhotos();
    const later = created && this._outbox.enabled;
    /** Files that got through but were not confirmed: only the confirmation is left. */
    const fileIds = new Map<StagedPhoto, number>();
    const removed = this._removedFileIds;
    const results$: Observable<{ ok: boolean; staged?: StagedPhoto; removedId?: number; error?: unknown }>[] = [
      ...removed.map(id =>
        this._upload.deleteFile(id).pipe(
          map(() => ({ ok: true, removedId: id })),
          catchError(() => of({ ok: false, removedId: id })),
        ),
      ),
      ...staged.map(p => {
        const upload$ = this._upload.uploadFile(p.file, 'trip_moment', saved.id, fileId => fileIds.set(p, fileId));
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
        return;
      }
      // Partial failure: keep the panel, now bound to the saved moment.
      this.moment = saved;
      const uploaded = new Set(results.filter(r => r.ok && r.staged).map(r => r.staged));
      staged.filter(p => uploaded.has(p)).forEach(p => URL.revokeObjectURL(p.previewUrl));
      this.stagedPhotos.set(staged.filter(p => !uploaded.has(p)));
      this._removedFileIds = results.filter(r => !r.ok && r.removedId !== undefined).map(r => r.removedId!);
      this._loadExistingPhotos(saved.id);
      this.photosFailed.set(true);
      this._stagedChanged();
      this.savedKeepOpen.emit(saved);
    });
  }

  /** Stores the create on the phone and finishes the form; `false` when it could not be stored. */
  private async _queue(
    payload: TripMomentPayload,
    photos: UnsentPhoto[],
    serverId?: number,
  ): Promise<boolean> {
    const stored = await this._outbox.queue({
      clientId: this._clientId!,
      scope: this._scope,
      tripId: this.trip.id,
      kind: 'moment',
      payload,
      photos,
      serverId,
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
      kind: 'memory',
      tripId: this.trip.id,
      // Add mode: the expense the memory was started from (the picked link is in `values`).
      expenseId: this.isEdit ? null : (this.expense?.id ?? null),
      momentId: this.moment?.id ?? null,
      values: {
        form: this.form.getRawValue(),
        rating: this.rating(),
        linkedId: this.linkedId(),
        latitude: this._latitude,
        longitude: this._longitude,
        countryCode: this._countryCode,
        locationSource: this._locationSource,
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
      this.stagedPhotos().map(p => ({ file: p.file, flag: false })),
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
      rating?: number | null;
      linkedId?: number | null;
      latitude?: number | null;
      longitude?: number | null;
      countryCode?: string | null;
      locationSource?: TripLocationSource | null;
      clientId?: string;
    };
    if (v.clientId && this._clientId) this._clientId = v.clientId;
    if (v.form) this.form.patchValue(v.form, { emitEvent: false });
    this.rating.set(v.rating ?? null);
    if (!this.isEdit && !this.locked) this.linkedId.set(v.linkedId ?? null);
    this._latitude = v.latitude ?? null;
    this._longitude = v.longitude ?? null;
    this._countryCode = v.countryCode ?? null;
    this._locationSource = v.locationSource ?? null;
    // EXIF prefill is not re-run: whatever it filled is already in the saved values.
    this.stagedPhotos.set(r.files.map(f => ({ file: f.file, previewUrl: URL.createObjectURL(f.file) })));
    this.form.markAsDirty();
    this._draftActive = true;
    this.draftNotice.set(true);
    setTimeout(() => this.draftNotice.set(false), 4500);
  }
}
