import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  OnInit,
  TemplateRef,
  ViewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonIcon, IonSpinner, ToastController, ViewWillEnter, ViewWillLeave } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  arrowUndoOutline,
  bookOutline,
  carOutline,
  checkmarkCircleOutline,
  checkmarkOutline,
  chevronDownOutline,
  closeOutline,
  eyeOffOutline,
  eyeOutline,
} from 'ionicons/icons';
import { combineLatest, debounceTime, filter, Subject, take } from 'rxjs';
import { CarDto, CreateBlogEntryDto, UpdateBlogEntryDto, BlogEntryDto } from '@hau/autogenapi/models';
import { BlogService } from '@hau/autogenapi/services';
import { BlogFacade } from '@hau/features/blog/state/blog.facade';
import { BootstrapFacade } from '@hau/shared/state/bootstrap/bootstrap.facade';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { OverlayBackDirective } from '@hau/core/navigation/overlay-back.directive';
import { InputType, FormFieldComponent } from '@hau/shared/component/form-field/form-field.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { PhotoPickerComponent, PhotoPickerItem } from '@hau/shared/component/photo-picker/photo-picker.component';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  assignTagColor,
  BlogCategory,
  BlogTag,
  VEHICLE_ENTRY_CATEGORIES,
  VehicleEntryCategory,
} from '../models/blog.model';
import { BlogSeries, JournalAiAction, JournalAssistResult, JournalQuota } from '../models/journal-ai.model';
import { JournalApiService } from '../data/journal-api.service';
import { JournalListFocus } from '../data/journal-list-focus';
import { JournalDraft, JournalDraftStore, StoredJournalDraft } from '../data/journal-draft.store';
import {
  canonicalDoc,
  docCaptions,
  docImageSources,
  docText,
  titleFromText,
  toStoredSrc,
  withDocCaptions,
  withoutDocImages,
} from '../content/journal-content';
import { TiptapEditorComponent } from '../components/tiptap-editor/tiptap-editor.component';
import { JournalAiAssistantComponent } from '../components/ai-assistant/ai-assistant.component';
import { JournalAiPreviewComponent } from '../components/ai-preview/ai-preview.component';
import { JournalArticleComponent } from '../components/journal-article/journal-article.component';

interface WriteForm {
  title: FormControl<string>;
  date: FormControl<string>;
  contentJson: FormControl<Record<string, unknown> | null>;
  vehicleCategory: FormControl<VehicleEntryCategory | null>;
  km: FormControl<number | null>;
  price: FormControl<number | null>;
}

/** What an accepted AI proposal replaced, so it can be taken back. */
type AiUndo = Pick<JournalDraft, 'title' | 'contentJson' | 'tags' | 'vehicleCategory'>;

const NEW_SERIES = 'new';
const AUTOSAVE_MS = 800;

@Component({
  selector: 'app-blog-entry-write',
  templateUrl: 'blog-entry-write.component.html',
  styleUrls: ['./blog-entry-write.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonContent,
    IonIcon,
    IonSpinner,
    ReactiveFormsModule,
    TiptapEditorComponent,
    TranslocoPipe,
    ImageUrlPipe,
    DropdownComponent,
    FormFieldComponent,
    PhotoPickerComponent,
    OverlayBackDirective,
    JournalAiAssistantComponent,
    JournalAiPreviewComponent,
    JournalArticleComponent,
  ],
})
export class BlogEntryWriteComponent implements OnInit, ViewWillEnter, ViewWillLeave {
  protected readonly InputType = InputType;

  private readonly _destroyRef = inject(DestroyRef);
  private readonly _elRef = inject(ElementRef);
  private readonly _cdr = inject(ChangeDetectorRef);
  private readonly _route = inject(ActivatedRoute);
  private readonly _navHistory = inject(NavigationHistoryService);
  private readonly _blogFacade = inject(BlogFacade);
  private readonly _bootstrap = inject(BootstrapFacade);
  private readonly _blogService = inject(BlogService);
  private readonly _journalApi = inject(JournalApiService);
  private readonly _drafts = inject(JournalDraftStore);
  private readonly _listFocus = inject(JournalListFocus);
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _toastCtrl = inject(ToastController);

  @ViewChild('headerActionsTpl') private _headerActionsTpl!: TemplateRef<unknown>;
  @ViewChild('headerStartActionsTpl') private _headerStartActionsTpl!: TemplateRef<unknown>;
  @ViewChild(TiptapEditorComponent) private _editor?: TiptapEditorComponent;
  @ViewChild(IonContent) private _content?: IonContent;

  isEditMode = false;
  editEntryId: number | null = null;
  isPublished = false;
  /** False until an edited entry has arrived — nothing may be saved over it before that. */
  ready = false;

  // ── Where the entry belongs ──────────────────────────────────────
  activeCategory: BlogCategory = 'PERSONAL';
  /** Opened from one car's journal: that car, no choosing. */
  carLocked = false;
  cars: CarDto[] = [];
  selectedCarId: number | null = null;
  series: BlogSeries[] = [];
  seriesId: number | null = null;
  creatingSeries = false;
  newSeriesTitle = '';
  seriesBusy = false;

  tags: BlogTag[] = [];
  tagInput = '';

  /** Uploaded as soon as picked, so they can go into the text and be seen by the assistant. */
  photos: PhotoPickerItem[] = [];
  private readonly _uploading = new Set<File>();
  private readonly _failed = new Set<File>();

  /** Set once Save was pressed — drives the vehicle required error. */
  submitAttempted = false;
  isSaving = false;
  showCancelConfirm = false;
  showPreview = false;
  /** Phone only: the details box is folded away until asked for. */
  detailsOpen = false;

  // ── Autosave on this device ──────────────────────────────────────
  savedAt: number | null = null;
  /** Set while the notice about recovered writing is on screen; `previous` is the way back. */
  restored: { savedAt: number; state: string; previous: JournalDraft; photos: PhotoPickerItem[] } | null = null;
  private _draftKey: string | null = null;
  private _baseline = '';
  private _finished = false;
  private readonly _changes$ = new Subject<void>();

  // ── AI assistant ─────────────────────────────────────────────────
  aiQuota: JournalQuota | null = null;
  aiBusy = false;
  aiError: string | null = null;
  aiResult: JournalAssistResult | null = null;
  aiCorrected = false;
  aiUndo: AiUndo | null = null;

  readonly form = new FormGroup<WriteForm>({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    date: new FormControl(this._todayIso(), { nonNullable: true, validators: [Validators.required] }),
    contentJson: new FormControl<Record<string, unknown> | null>(null),
    vehicleCategory: new FormControl<VehicleEntryCategory | null>(null),
    km: new FormControl<number | null>(null),
    price: new FormControl<number | null>(null),
  });

  constructor() {
    addIcons({
      addOutline,
      arrowUndoOutline,
      bookOutline,
      carOutline,
      checkmarkCircleOutline,
      checkmarkOutline,
      chevronDownOutline,
      closeOutline,
      eyeOffOutline,
      eyeOutline,
        });
  }

  get isVehicle(): boolean {
    return this.activeCategory === 'VEHICLE';
  }

  get headingLabel(): string {
    if (this.aiResult) return this._transloco.translate('blog.ai.preview.title');
    return (
      this.form.controls.title.value ||
      this._transloco.translate(this.isEditMode ? 'blog.writeHeading.edit' : 'blog.writeHeading.new')
    );
  }

  get selectedCar(): CarDto | null {
    return this.cars.find(c => c.id === this.selectedCarId) ?? null;
  }

  get carMissing(): boolean {
    return this.submitAttempted && this.isVehicle && this.selectedCarId === null;
  }

  get coverUrl(): string | null {
    return (this.photos.find(p => p.isDefault) ?? this.photos[0])?.url ?? null;
  }

  get hasText(): boolean {
    return !!(this.form.controls.title.value.trim() || docText(this.form.controls.contentJson.value));
  }

  get uploading(): boolean {
    return this._uploading.size > 0;
  }
  get uploadFailed(): boolean {
    return this._failed.size > 0;
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    this._headerActions.setTitle(this.headingLabel);
    this._headerActions.set(this._headerActionsTpl);
    this._headerActions.setStart(this._headerStartActionsTpl);
  }

  ionViewWillLeave(): void {
    this.flushDraft();
    this._headerActions.clearTitle();
    this._headerActions.clear();
  }

  ngOnInit(): void {
    combineLatest([this._bootstrap.ownedCars$, this._bootstrap.sharedCars$])
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(([owned, shared]) => {
        this.cars = [...owned, ...shared.map(s => s.car).filter(c => !owned.some(o => o.id === c.id))];
        if (!this.isEditMode && this.isVehicle && this.selectedCarId === null && this.cars.length === 1) {
          this._setCar(this.cars[0].id);
          this._baseline = this._serialize();
        }
      });

    const id = this._route.snapshot.paramMap.get('id');
    const params = this._route.snapshot.queryParamMap;

    if (id) {
      this.isEditMode = true;
      this.editEntryId = Number(id);
      this._blogFacade.loadEntry(this.editEntryId);
      this._blogFacade.entry$
        .pipe(
          filter((entry): entry is BlogEntryDto => entry?.id === this.editEntryId),
          take(1),
          takeUntilDestroyed(this._destroyRef),
        )
        .subscribe(entry => {
          if (!entry.is_author) {
            this._navHistory.replaceCurrent(`/main/blog/${entry.id}`);
            return;
          }
          this._hydrate(entry);
          this._startAutosave(`entry-${entry.id}`, new Date(entry.updated_at).getTime());
        });
    } else {
      const category = params.get('category') === 'VEHICLE' ? 'VEHICLE' : 'PERSONAL';
      const carId = Number(params.get('carId')) || null;
      this.activeCategory = category;
      if (category === 'VEHICLE' && carId) {
        this.carLocked = true;
        this._setCar(carId);
        this.seriesId = Number(params.get('seriesId')) || null;
      } else if (category === 'VEHICLE' && this.cars.length === 1) {
        this._setCar(this.cars[0].id);
      }
      this._startAutosave(`new-${category}-${carId ?? 0}`, 0);
    }

    this.form.valueChanges.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => {
      this._headerActions.setTitle(this.headingLabel);
      this.changed();
    });
  }

  // ── Context: personal / car / series ─────────────────────────────
  setCategory(category: BlogCategory): void {
    if (category === this.activeCategory) return;
    this.activeCategory = category;
    this.aiError = null;
    if (category === 'VEHICLE' && this.selectedCarId === null && this.cars.length === 1) {
      this._setCar(this.cars[0].id);
    }
    this.changed();
  }

  get carOptions(): DropdownOption[] {
    return this.cars.map(c => ({
      value: c.id,
      label: [`${c.make} ${c.model}`, c.license_plate].filter(Boolean).join(' · '),
    }));
  }

  onCarChange(value: string | number): void {
    const carId = Number(value);
    if (carId === this.selectedCarId) return;
    this.seriesId = null;
    this._setCar(carId);
    this.changed();
  }

  private _setCar(carId: number): void {
    this.selectedCarId = carId;
    this.series = [];
    this.creatingSeries = false;
    this._journalApi
      .getSeries(carId)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: series => {
          if (carId !== this.selectedCarId) return;
          this.series = series;
          this._cdr.markForCheck();
        },
        error: () => {},
      });
  }

  get seriesOptions(): DropdownOption[] {
    return [
      { value: '', label: this._transloco.translate('blog.series.none') },
      ...this.series.map(s => ({ value: s.id, label: s.title })),
      { value: NEW_SERIES, label: this._transloco.translate('blog.series.createOption') },
    ];
  }

  onSeriesChange(value: string | number): void {
    if (value === NEW_SERIES) {
      this.creatingSeries = true;
      return;
    }
    this.creatingSeries = false;
    this.seriesId = value === '' ? null : Number(value);
    this.changed();
  }

  createSeries(): void {
    const title = this.newSeriesTitle.trim();
    const carId = this.selectedCarId;
    if (!title || carId === null || this.seriesBusy) return;
    this.seriesBusy = true;
    this._journalApi
      .createSeries(carId, title)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: series => {
          this.series = [series, ...this.series];
          this.seriesId = series.id;
          this.creatingSeries = false;
          this.newSeriesTitle = '';
          this.seriesBusy = false;
          this.changed();
          this._cdr.markForCheck();
        },
        error: () => {
          this.seriesBusy = false;
          void this._toast('blog.series.createFailed');
          this._cdr.markForCheck();
        },
      });
  }

  // ── Category + tags ──────────────────────────────────────────────
  get vehicleCategoryOptions(): DropdownOption[] {
    return [
      { value: '', label: this._transloco.translate('blog.form.selectCategory') },
      ...VEHICLE_ENTRY_CATEGORIES.map(cat => ({ value: cat.value, label: this._transloco.translate(cat.label) })),
    ];
  }

  onVehicleCategoryChange(value: string | number): void {
    this.form.controls.vehicleCategory.setValue(value === '' ? null : (value as VehicleEntryCategory));
  }

  onTagInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      this.addTagFromInput();
    }
  }

  onTagInputChange(event: Event): void {
    this.tagInput = (event.target as HTMLInputElement).value;
  }

  addTagFromInput(): void {
    this._addTag(this.tagInput);
    this.tagInput = '';
    this.changed();
  }

  removeTag(label: string): void {
    this.tags = this.tags.filter(t => t.label !== label);
    this.changed();
  }

  private _addTag(raw: string): void {
    const label = raw.trim().replace(/,/g, '');
    if (!label || this.tags.some(t => t.label.toLowerCase() === label.toLowerCase())) return;
    this.tags = [...this.tags, { label, color: assignTagColor(label) }];
  }

  // ── Photos ───────────────────────────────────────────────────────
  onPhotosChange(next: PhotoPickerItem[]): void {
    const kept = new Set(next.map(p => toStoredSrc(p.url)));
    const removed = new Set(this.photos.map(p => toStoredSrc(p.url)).filter(url => !kept.has(url)));
    this.photos = next;
    this.syncCaptions();

    // A photo removed from the entry leaves the story too.
    const content = this.form.controls.contentJson.value;
    if (removed.size && content) {
      this.form.controls.contentJson.setValue(withoutDocImages(content, removed) as Record<string, unknown>);
    }
    for (const file of this._failed) {
      if (!next.some(p => p.file === file)) this._failed.delete(file);
    }
    for (const photo of next) {
      if (photo.file && !this._uploading.has(photo.file) && !this._failed.has(photo.file)) this._upload(photo.file);
    }
    this.changed();
  }

  retryUploads(): void {
    const files = [...this._failed];
    this._failed.clear();
    files.forEach(file => this._upload(file));
  }

  private _upload(file: File): void {
    this._uploading.add(file);
    this._blogService
      .uploadImage(file)
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: ({ url }) => {
          this._uploading.delete(file);
          this.photos = this.photos.map(p =>
            p.file === file ? { url, isDefault: p.isDefault, caption: p.caption } : p,
          );
          this.syncCaptions();
          this.changed();
          this._cdr.markForCheck();
        },
        error: () => {
          this._uploading.delete(file);
          this._failed.add(file);
          this._cdr.markForCheck();
        },
      });
  }

  /** Stable reference for the picker. */
  readonly isInText = (photo: PhotoPickerItem): boolean =>
    docImageSources(this.form.controls.contentJson.value).includes(toStoredSrc(photo.url));

  get coverInText(): boolean {
    return !!this.coverUrl && docImageSources(this.form.controls.contentJson.value).includes(toStoredSrc(this.coverUrl));
  }

  /** The button under a photo: puts it in the story, or takes it out if it is already there. */
  toggleInText(photo: PhotoPickerItem): void {
    this.showPreview = false;
    if (this.isInText(photo)) {
      this._editor?.removePhoto(photo.url);
      void this._toast('blog.editor.photoRemoved', 'medium', 1500);
      return;
    }
    this._editor?.insertPhoto(photo.url);
    this.syncCaptions();
    void this._toast('blog.editor.photoInserted', 'success', 1500);
  }

  /** Enter in a caption: the photo goes into the story with it, or its text there is confirmed. */
  applyCaption(photo: PhotoPickerItem): void {
    if (photo.file || !photo.caption?.trim()) return;
    if (!this.isInText(photo)) {
      this.toggleInText(photo);
      return;
    }
    this.syncCaptions();
    void this._toast('blog.editor.captionApplied', 'success', 1500);
  }

  /** Photos in the text show the captions written next to the gallery. */
  syncCaptions(): void {
    this._editor?.setCaptions(this._captions());
  }

  private _captions(): Map<string, string> {
    return new Map(this.photos.map(p => [toStoredSrc(p.url), p.caption ?? '']));
  }

  private _captioned(doc: Record<string, unknown>): Record<string, unknown> {
    return withDocCaptions(doc, this._captions()) as Record<string, unknown>;
  }

  // ── AI assistant ─────────────────────────────────────────────────
  onAssistantToggle(enabled: boolean): void {
    this.aiError = null;
    if (enabled) this._loadQuota();
  }

  runAssistant(actions: JournalAiAction[]): void {
    if (this.aiBusy || !this.ready) return;
    this.aiError = null;
    if (this.uploading || this.uploadFailed) {
      this.aiError = this._transloco.translate('blog.ai.errors.uploads');
      return;
    }
    if (actions.includes('generate') && this.selectedCarId === null) {
      this.aiError = this._transloco.translate('blog.ai.errors.noCar');
      return;
    }
    const value = this.form.getRawValue();
    this.aiBusy = true;
    this._journalApi
      .assist({
        actions,
        category: this.activeCategory,
        title: value.title.trim() || undefined,
        content_json: value.contentJson ?? undefined,
        images: this.photos.map(p => p.url),
        cover: this.coverUrl ?? undefined,
        lang: this._transloco.getActiveLang(),
        ...(this.isVehicle
          ? {
              car_id: this.selectedCarId ?? undefined,
              series_id: this.seriesId ?? undefined,
              entry_id: this.editEntryId ?? undefined,
              date: value.date || undefined,
              km: this._number(value.km) ?? undefined,
              vehicle_category: value.vehicleCategory ?? undefined,
            }
          : {}),
      })
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: result => {
          this.aiBusy = false;
          // The assistant never writes captions; the proposal shows the author's.
          this.aiResult = { ...result, content_json: this._captioned(result.content_json) };
          this.aiQuota = result.quota;
          this.aiCorrected = actions.includes('correct');
          this._showTop();
          this._cdr.markForCheck();
        },
        error: err => {
          this.aiBusy = false;
          this.aiError = this._aiMessage(err);
          this._loadQuota();
          this._cdr.markForCheck();
        },
      });
  }

  acceptAi(): void {
    const result = this.aiResult;
    if (!result) return;
    const value = this.form.getRawValue();
    this.aiUndo = {
      title: value.title,
      contentJson: value.contentJson,
      tags: this.tags,
      vehicleCategory: value.vehicleCategory,
    };
    result.tags?.forEach(tag => this._addTag(tag));
    this.form.patchValue({
      title: result.title || value.title,
      contentJson: this._captioned(result.content_json),
      vehicleCategory: value.vehicleCategory ?? result.vehicle_category,
    });
    this.form.markAsDirty();
    this.dismissAi();
    this.changed();
  }

  dismissAi(): void {
    this.aiResult = null;
    this._showTop();
    this._cdr.markForCheck();
  }

  private _showTop(): void {
    this._headerActions.setTitle(this.headingLabel);
    void this._content?.scrollToTop();
  }

  undoAi(): void {
    const undo = this.aiUndo;
    if (!undo) return;
    this.aiUndo = null;
    this.tags = undo.tags;
    this.form.patchValue({ title: undo.title, contentJson: undo.contentJson, vehicleCategory: undo.vehicleCategory });
    this.changed();
  }

  private _loadQuota(): void {
    this._journalApi
      .getQuota()
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: quota => {
          this.aiQuota = quota;
          this._cdr.markForCheck();
        },
        error: () => {},
      });
  }

  private _aiMessage(err: unknown): string {
    const body = (err as { error?: { code?: string; reason?: string } })?.error;
    const keys: Record<string, string> = {
      JOURNAL_GENERATION_LIMIT: `blog.ai.limit.${body?.reason === 'weekly' ? 'weekly' : 'daily'}`,
      JOURNAL_GENERATION_RUNNING: 'blog.ai.errors.running',
      JOURNAL_NOTES_TOO_SHORT: 'blog.ai.errors.notesShort',
      JOURNAL_TEXT_TOO_LONG: 'blog.ai.errors.tooLong',
      JOURNAL_NOTHING_TO_DO: 'blog.ai.errors.nothing',
      AI_QUOTA_EXCEEDED: 'blog.ai.errors.quota',
      AI_DISABLED: 'blog.ai.errors.unavailable',
      AI_UNAVAILABLE: 'blog.ai.errors.unavailable',
    };
    return this._transloco.translate(keys[body?.code ?? ''] ?? 'blog.ai.errors.generic');
  }

  // ── Autosave ─────────────────────────────────────────────────────
  changed(): void {
    this._changes$.next();
  }

  private _startAutosave(entryKey: string, savedOnServerAt: number): void {
    this.ready = true;
    this._baseline = this._serialize();
    this._changes$
      .pipe(debounceTime(AUTOSAVE_MS), takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.flushDraft());
    this._bootstrap.me$
      .pipe(filter(Boolean), take(1), takeUntilDestroyed(this._destroyRef))
      .subscribe(me => {
        this._draftKey = this._drafts.key(me.id, entryKey);
        const stored = this._drafts.read(this._draftKey);
        if (!stored) return;
        if (stored.savedAt > savedOnServerAt && this._serialize(stored.draft) !== this._baseline) this._restore(stored);
        else this._drafts.remove(this._draftKey);
      });
  }

  /** Writes the draft now, or drops it when nothing differs from what is saved. */
  @HostListener('window:pagehide')
  @HostListener('document:visibilitychange')
  flushDraft(): void {
    if (!this._draftKey || this._finished) return;
    const state = this._serialize();
    // Once the author writes on, the notice has served its purpose.
    if (this.restored && state !== this.restored.state) this.restored = null;
    if (state === this._baseline) {
      this._drafts.remove(this._draftKey);
      this.savedAt = null;
    } else if (this._drafts.write(this._draftKey, this._snapshot())) {
      this.savedAt = Date.now();
    }
    this._cdr.markForCheck();
  }

  /** Unsaved writing comes back by itself — asking every time gets in the way. */
  private _restore({ savedAt, draft }: StoredJournalDraft): void {
    const previous = this._snapshot();
    const photos = this.photos;
    this._apply(draft, draft.photos);
    this.form.markAsDirty();
    this.savedAt = savedAt;
    this.restored = { savedAt, state: this._serialize(), previous, photos };
    this._cdr.markForCheck();
  }

  /** Back to what was there before the recovery, forgetting the unsaved writing. */
  discardRestored(): void {
    const restored = this.restored;
    if (!restored) return;
    this.restored = null;
    this._apply(restored.previous, restored.photos);
    this.form.markAsPristine();
    this.flushDraft();
  }

  private _apply(draft: JournalDraft, photos: PhotoPickerItem[]): void {
    this.activeCategory = draft.category;
    if (draft.carId !== null && draft.carId !== this.selectedCarId) this._setCar(draft.carId);
    this.selectedCarId = draft.carId;
    this.seriesId = draft.seriesId;
    this.tags = draft.tags;
    this.photos = photos;
    this.form.patchValue({
      title: draft.title,
      date: draft.date,
      contentJson: draft.contentJson,
      vehicleCategory: draft.vehicleCategory,
      km: draft.km,
      price: draft.price,
    });
  }

  restorableTime(savedAt: number): string {
    return new Date(savedAt).toLocaleString(this._transloco.getActiveLang(), {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  private _snapshot(): JournalDraft {
    const value = this.form.getRawValue();
    return {
      category: this.activeCategory,
      carId: this.selectedCarId,
      seriesId: this.seriesId,
      title: value.title,
      date: value.date,
      contentJson: value.contentJson,
      vehicleCategory: value.vehicleCategory,
      km: value.km,
      price: value.price,
      tags: this.tags,
      // Only uploaded photos have an address that survives a restart.
      photos: this.photos
        .filter(p => !p.file)
        .map(p => ({ url: p.url, isDefault: p.isDefault, ...(p.caption ? { caption: p.caption } : {}) })),
    };
  }

  /** For comparing: two states that read the same give the same string. */
  private _serialize(draft: JournalDraft = this._snapshot()): string {
    return JSON.stringify({ ...draft, contentJson: canonicalDoc(draft.contentJson) });
  }

  // ── Leaving ──────────────────────────────────────────────────────
  cancel(): void {
    const hasChanges = this.ready && (this._serialize() !== this._baseline || this.photos.some(p => !!p.file));
    if (hasChanges) this.showCancelConfirm = true;
    else this._navigateBack();
  }

  confirmDiscard(): void {
    this.showCancelConfirm = false;
    this._finish();
    this._navigateBack();
  }

  confirmSave(): void {
    this.showCancelConfirm = false;
    this._submit(this.isPublished ? 'PUBLISHED' : 'DRAFT');
  }

  private _finish(): void {
    this._finished = true;
    if (this._draftKey) this._drafts.remove(this._draftKey);
  }

  private _navigateBack(): void {
    this._navHistory.back();
  }

  // ── Save ─────────────────────────────────────────────────────────
  publish(): void {
    this._submit('PUBLISHED');
  }
  saveDraft(): void {
    this._submit('DRAFT');
  }

  private _submit(status: 'DRAFT' | 'PUBLISHED'): void {
    if (this.isSaving || !this.ready) return;
    if (this.uploading) {
      void this._toast('blog.form.photosUploading');
      return;
    }
    if (this.uploadFailed) {
      void this._toast('blog.form.photosFailed');
      return;
    }
    this.submitAttempted = true;
    this.showPreview = false;

    // No title is fine as long as there is something written to name it after.
    const title = this.form.controls.title;
    if (!title.value.trim()) title.setValue(titleFromText(docText(this.form.controls.contentJson.value)));
    if (this.form.controls.date.invalid) this.detailsOpen = true;

    if (!revealInvalidFields(this.form, this._elRef, { extraInvalid: () => this.carMissing })) return;
    this._persist(status);
  }

  private _persist(status: 'DRAFT' | 'PUBLISHED'): void {
    const value = this.form.getRawValue();
    const images = this.photos.map(p => p.url);
    const common = {
      category: this.activeCategory,
      title: value.title.trim(),
      date: value.date,
      content_json: value.contentJson ? this._captioned(value.contentJson) : undefined,
      status,
      tags: this.tags.map(t => ({ label: t.label, color: t.color })),
      images,
      image_captions: this.photos.map(p => p.caption?.trim() ?? ''),
    };
    // `null` clears a field on update; creation simply leaves it out.
    const vehicle = this.isVehicle;
    const details = {
      cover_image_url: this.coverUrl,
      car_id: vehicle ? this.selectedCarId : null,
      series_id: vehicle ? this.seriesId : null,
      vehicle_category: vehicle ? value.vehicleCategory : null,
      km: vehicle ? this._number(value.km) : null,
      price: vehicle ? this._number(value.price) : null,
    };

    this.isSaving = true;
    const save$ =
      this.isEditMode && this.editEntryId != null
        ? this._blogFacade.updateEntry(this.editEntryId, { ...common, ...details } satisfies UpdateBlogEntryDto)
        : this._blogFacade.createEntry({
            ...common,
            ...(Object.fromEntries(Object.entries(details).filter(([, v]) => v !== null)) as Partial<CreateBlogEntryDto>),
            is_pinned: false,
          });

    save$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe({
      next: () => {
        this.isSaving = false;
        this._finish();
        this._listFocus.request(details.car_id);
        if (!this.isEditMode && status === 'PUBLISHED') this._openCreated();
        else this._navigateBack();
      },
      error: () => {
        this.isSaving = false;
        void this._toast('blog.form.saveFailed');
        this._cdr.markForCheck();
      },
    });
  }

  /** A freshly published post is shown, in place of the composer — Back leads to where it was opened from. */
  private _openCreated(): void {
    this._blogFacade.entry$.pipe(take(1)).subscribe(entry => {
      if (entry) this._navHistory.replaceCurrent(`/main/blog/${entry.id}`);
      else this._navigateBack();
    });
  }

  private _hydrate(entry: BlogEntryDto): void {
    this.activeCategory = entry.category as BlogCategory;
    this.isPublished = entry.status === 'PUBLISHED';
    this.tags = entry.tags.map(t => ({ label: t.label, color: t.color as BlogTag['color'] }));

    const inText = docCaptions(entry.content_json);
    const photos: PhotoPickerItem[] = entry.images.map(img => ({
      url: img.url,
      id: img.id,
      isDefault: false,
      caption: img.caption ?? inText.get(toStoredSrc(img.url)),
    }));
    if (entry.cover_image_url) {
      const match = photos.find(p => p.url === entry.cover_image_url);
      if (match) match.isDefault = true;
      // Legacy entries uploaded the cover separately from the gallery —
      // fold it in as its own gallery entry so it now shows up everywhere.
      else photos.unshift({ url: entry.cover_image_url, isDefault: true });
    } else if (photos.length > 0) {
      photos[0].isDefault = true;
    }
    this.photos = photos;

    if (entry.car_id != null) this._setCar(entry.car_id);
    this.seriesId = entry.series_id;

    this.form.patchValue({
      title: entry.title,
      date: entry.date.split('T')[0],
      contentJson: entry.content_json ?? this._docFromText(entry.content),
      vehicleCategory: (entry.vehicle_category as VehicleEntryCategory) ?? null,
      km: entry.km ?? null,
      price: entry.price ?? null,
    });
  }

  /** Old plain-text entries open in the editor instead of losing their text. */
  private _docFromText(text: string): Record<string, unknown> | null {
    const paragraphs = text.split(/\n+/).map(p => p.trim()).filter(Boolean);
    if (!paragraphs.length) return null;
    return {
      type: 'doc',
      content: paragraphs.map(p => ({ type: 'paragraph', content: [{ type: 'text', text: p }] })),
    };
  }

  private _number(value: number | string | null): number | null {
    if (value === null || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  private _todayIso(): string {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().split('T')[0];
  }

  private async _toast(key: string, color = 'warning', duration = 3500): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate(key),
      duration,
      color,
      position: 'top',
    });
    await toast.present();
  }
}
