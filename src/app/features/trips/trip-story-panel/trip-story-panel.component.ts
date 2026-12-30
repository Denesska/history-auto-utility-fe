import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
import { HttpErrorResponse } from '@angular/common/http';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  addOutline,
  arrowBackOutline,
  arrowForwardOutline,
  checkmarkCircle,
  closeOutline,
  refreshOutline,
  saveOutline,
  sparklesOutline,
} from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { AiQuotaService } from '@hau/core/ai-quota.service';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { JournalApiService } from '../../blog/data/journal-api.service';
import { JournalQuota } from '../../blog/models/journal-ai.model';
import {
  StoryBlock,
  Trip,
  TripHighlight,
  TripPhoto,
  TripStoryGenerateResult,
  TripStoryLang,
  TripStoryTone,
} from '../trips.model';
import { TripsService } from '../trips.service';
import { formatMoney, formatTripDay } from '../trips.util';
import { ImageFallbackDirective } from '@hau/shared/directive/image-fallback.directive';

const MAX_PHOTOS = 12;
const STATUS_MESSAGE_COUNT = 8;
const STATUS_ROTATE_MS = 3500;
const MAX_KEY_POINTS = 12;
const MAX_POINT_LEN = 200;
const MAX_LEAVE_OUT = 500;
/** Highlights that start selected (when the trip has them). */
const PRESELECTED: ReadonlyArray<TripHighlight['key']> = ['best_rated', 'priciest', 'countries', 'distance'];
const POINT_PLACEHOLDERS = ['flatTire', 'pizza', 'sunrise'];

/** `points` (key points) and `setup` (style: tone + photos) are the two guided steps. */
type StoryStep = 'points' | 'setup' | 'generating' | 'preview';

interface HighlightVm {
  id: string;
  text: string;
}

interface ToneVm {
  value: TripStoryTone;
  icon: string;
  emoji: string;
}

interface PreviewBlockVm {
  block: StoryBlock;
  photos: TripPhoto[];
}

/**
 * "Turn this trip into a story" flow in a full-screen panel (same mechanism as `TripMomentPanelComponent`):
 * key points -> style (tone + photos) -> generating -> preview (editable title) -> save as a DRAFT Jurnal entry.
 *
 * Usage: `@if (open) { <app-trip-story-panel [trip]="trip" (closed)="..." (saved)="onSaved($event)"> }`.
 * `saved` carries the new Jurnal entry id.
 */
@Component({
  selector: 'app-trip-story-panel',
  templateUrl: 'trip-story-panel.component.html',
  styleUrls: ['./trip-story-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [ImageFallbackDirective, IonIcon, IonSpinner, TranslocoPipe, FullscreenPanelComponent],
})
export class TripStoryPanelComponent implements OnInit, OnDestroy {
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _tripsService = inject(TripsService);
  private readonly _journalApi = inject(JournalApiService);
  private readonly _aiQuota = inject(AiQuotaService);
  private readonly _transloco = inject(TranslocoService);

  @Input({ required: true }) trip!: Trip;

  @Output() readonly closed = new EventEmitter<void>();
  /** Emitted with the new Jurnal entry id after the story was saved. */
  @Output() readonly saved = new EventEmitter<number>();

  readonly maxPhotos = MAX_PHOTOS;
  readonly tones: ToneVm[] = [
    { value: 'funny', icon: 'happy-outline', emoji: '😄' },
    { value: 'warm', icon: 'heart-outline', emoji: '🥰' },
    { value: 'short', icon: 'stopwatch-outline', emoji: '⚡' },
  ];

  readonly step = signal<StoryStep>('points');
  readonly tone = signal<TripStoryTone>('funny');

  // Key points step
  readonly maxPointLen = MAX_POINT_LEN;
  readonly maxLeaveOut = MAX_LEAVE_OUT;
  readonly maxKeyPoints = MAX_KEY_POINTS;
  readonly placeholderKey = POINT_PLACEHOLDERS[Math.floor(Math.random() * POINT_PLACEHOLDERS.length)];
  readonly highlights = signal<HighlightVm[]>([]);
  readonly highlightsLoading = signal(true);
  private readonly _selectedHighlightIds = signal<string[]>([]);
  readonly customPoints = signal<string[]>([]);
  readonly pointDraft = signal('');
  readonly leaveOut = signal('');
  readonly leaveOutOpen = signal(false);
  readonly pointCount = computed(() => this._selectedHighlightIds().length + this.customPoints().length);
  readonly canAddPoint = computed(() => !!this.pointDraft().trim() && this.pointCount() < MAX_KEY_POINTS);

  readonly photos = signal<TripPhoto[]>([]);
  readonly photosLoading = signal(true);
  /** Selected photo ids in selection order. */
  readonly selectedIds = signal<number[]>([]);
  private readonly _coverId = signal<number | null>(null);
  /** The chosen cover, or the first selected photo. */
  readonly coverId = computed(() => {
    const sel = this.selectedIds();
    const c = this._coverId();
    return c !== null && sel.includes(c) ? c : (sel[0] ?? null);
  });

  readonly quota = signal<JournalQuota | null>(null);
  readonly error = signal<string | null>(null);
  readonly statusIdx = signal(0);

  readonly result = signal<TripStoryGenerateResult | null>(null);
  readonly title = signal('');
  readonly saving = signal(false);

  private readonly _photoMap = computed(() => new Map(this.photos().map(p => [p.id, p])));
  readonly previewBlocks = computed<PreviewBlockVm[]>(() => {
    const map = this._photoMap();
    return (this.result()?.blocks ?? []).map(block => ({
      block,
      photos:
        block.type === 'photos'
          ? block.photo_ids.map(id => map.get(id)).filter((p): p is TripPhoto => !!p)
          : [],
    }));
  });

  readonly quotaLeft = computed(() => {
    const q = this.quota();
    return q
      ? {
          day: Math.max(0, q.daily_limit - q.daily_used),
          week: Math.max(0, q.weekly_limit - q.weekly_used),
          exhausted: q.remaining === 0,
          limitedBy: q.limited_by,
        }
      : null;
  });

  private _sub: Subscription | null = null;
  private _timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    addIcons({
      addOutline,
      arrowBackOutline,
      arrowForwardOutline,
      checkmarkCircle,
      closeOutline,
      refreshOutline,
      saveOutline,
      sparklesOutline,
    });
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header — move the host to <body> (same as the moment panel).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);

    this._tripsService.getHighlights(this.trip.id).subscribe({
      next: list => {
        const vms = list.map(h => ({ id: h.id, text: this._sentence(h) }));
        this.highlights.set(vms);
        this._selectedHighlightIds.set(
          list.filter(h => PRESELECTED.includes(h.key)).slice(0, MAX_KEY_POINTS).map(h => h.id),
        );
        this.highlightsLoading.set(false);
      },
      error: () => this.highlightsLoading.set(false),
    });
    this._tripsService.getTripPhotos(this.trip.id).subscribe({
      next: photos => {
        this.photos.set(photos);
        this.selectedIds.set(photos.slice(0, MAX_PHOTOS).map(p => p.id));
        this.photosLoading.set(false);
      },
      error: () => this.photosLoading.set(false),
    });
    this._journalApi.getQuota().subscribe({ next: q => this.quota.set(q), error: () => {} });
  }

  ngOnDestroy(): void {
    this._stop();
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  close(): void {
    this._stop();
    this.closed.emit();
  }

  // ── Key points ─────────────────────────────────────────────────────

  isHighlightOn(id: string): boolean {
    return this._selectedHighlightIds().includes(id);
  }

  toggleHighlight(id: string): void {
    const sel = this._selectedHighlightIds();
    if (sel.includes(id)) {
      this._selectedHighlightIds.set(sel.filter(x => x !== id));
    } else if (this.pointCount() < MAX_KEY_POINTS) {
      this._selectedHighlightIds.set([...sel, id]);
    }
  }

  onPointInput(event: Event): void {
    this.pointDraft.set((event.target as HTMLInputElement).value);
  }

  addPoint(): void {
    if (!this.canAddPoint()) return;
    const text = this.pointDraft().trim().slice(0, MAX_POINT_LEN);
    this.customPoints.update(list => [...list, text]);
    this.pointDraft.set('');
  }

  removePoint(index: number): void {
    this.customPoints.update(list => list.filter((_, i) => i !== index));
  }

  onLeaveOutInput(event: Event): void {
    this.leaveOut.set((event.target as HTMLTextAreaElement).value.slice(0, MAX_LEAVE_OUT));
  }

  goToStyle(): void {
    this.error.set(null);
    this.step.set('setup');
  }

  goToPoints(): void {
    this.error.set(null);
    this.step.set('points');
  }

  // ── Style ──────────────────────────────────────────────────────────

  isSelected(id: number): boolean {
    return this.selectedIds().includes(id);
  }

  togglePhoto(id: number): void {
    const sel = this.selectedIds();
    if (sel.includes(id)) {
      this.selectedIds.set(sel.filter(x => x !== id));
    } else if (sel.length < MAX_PHOTOS) {
      this.selectedIds.set([...sel, id]);
    }
  }

  setCover(id: number, event: Event): void {
    event.stopPropagation();
    this._coverId.set(id);
  }

  // ── Generate ───────────────────────────────────────────────────────

  generate(): void {
    if (this.step() === 'generating') return;
    this.error.set(null);
    this.statusIdx.set(0);
    this.step.set('generating');
    this._timer = setInterval(
      () => this.statusIdx.update(i => (i + 1) % STATUS_MESSAGE_COUNT),
      STATUS_ROTATE_MS,
    );
    this._sub = this._tripsService
      .generateStory(this.trip.id, {
        tone: this.tone(),
        lang: this._lang(),
        photo_ids: this.selectedIds(),
        key_points: this._keyPoints(),
        ...(this.leaveOut().trim() ? { leave_out: this.leaveOut().trim() } : {}),
      })
      .subscribe({
        next: result => {
          this._stop();
          this.result.set(result);
          this.title.set(result.title);
          this.quota.set(result.quota);
          this.step.set('preview');
          this._aiQuota.checkWarning();
        },
        error: (err: HttpErrorResponse) => {
          this._stop();
          this.error.set(this._errorMessage(err));
          this.step.set(this.result() ? 'preview' : 'setup');
          this._journalApi.getQuota().subscribe({ next: q => this.quota.set(q), error: () => {} });
        },
      });
  }

  cancelGenerate(): void {
    this._stop();
    this.step.set(this.result() ? 'preview' : 'setup');
  }

  backToSetup(): void {
    this.error.set(null);
    this.step.set('setup');
  }

  // ── Save ───────────────────────────────────────────────────────────

  save(): void {
    const r = this.result();
    const title = this.title().trim();
    if (!r || !title || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    const cover = this.coverId();
    this._tripsService
      .saveStory(this.trip.id, {
        title,
        blocks: r.blocks,
        tags: r.tags,
        ...(cover !== null ? { cover_photo_id: cover } : {}),
      })
      .subscribe({
        next: ({ blog_entry_id }) => {
          this.saving.set(false);
          this.saved.emit(blog_entry_id);
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(this._errorMessage(err, 'trips.story.errors.save'));
        },
      });
  }

  onTitleInput(event: Event): void {
    this.title.set((event.target as HTMLInputElement).value);
  }

  // ── Helpers ────────────────────────────────────────────────────────

  private _stop(): void {
    this._sub?.unsubscribe();
    this._sub = null;
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
  }

  /** Selected suggestion sentences (in suggestion order) followed by the user's own points. */
  private _keyPoints(): string[] {
    const sel = new Set(this._selectedHighlightIds());
    const fromHighlights = this.highlights()
      .filter(h => sel.has(h.id))
      .map(h => h.text.slice(0, MAX_POINT_LEN));
    return [...fromHighlights, ...this.customPoints()].slice(0, MAX_KEY_POINTS);
  }

  /** Localized sentence for a highlight (`trips.story.points.<key>`) built from its params. */
  private _sentence(h: TripHighlight): string {
    const p = h.params as Record<string, any>;
    const params: Record<string, string | number> = {};
    switch (h.key) {
      case 'countries':
        params['n'] = p['codes'].length;
        params['flags'] = (p['codes'] as string[]).map(c => this._flag(c)).join(' ');
        break;
      case 'distance':
        params['km'] = Number(p['km']).toLocaleString(this._lang());
        break;
      case 'days':
        params['days'] = p['days'];
        break;
      case 'best_rated':
      case 'worst_rated':
        params['text'] = p['text'];
        params['rating'] = p['rating'];
        break;
      case 'priciest':
        params['description'] = p['description'];
        params['amount'] = formatMoney(p['amount'], p['currency']);
        break;
      case 'top_category':
        params['category'] = this._transloco.translate(`trips.category.${p['category']}`);
        params['percent'] = p['percent'];
        break;
      case 'busiest_day':
        params['date'] = formatTripDay(p['date']);
        params['total'] = formatMoney(p['total'], p['currency']);
        break;
      case 'over_budget':
      case 'under_budget':
        params['percent'] = p['percent'];
        break;
      default:
        params['count'] = p['count'];
    }
    return this._transloco.translate(`trips.story.points.${h.key}`, params);
  }

  private _flag(code: string): string {
    const c = code.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(c)
      ? String.fromCodePoint(...[...c].map(ch => 0x1f1e6 + ch.charCodeAt(0) - 65))
      : c;
  }

  private _lang(): TripStoryLang {
    const l = this._transloco.getActiveLang();
    return l === 'ro' || l === 'ru' ? l : 'en';
  }

  private _errorMessage(err: HttpErrorResponse, fallbackKey = 'trips.story.errors.generic'): string {
    const body = err?.error as { code?: string; reason?: string } | undefined;
    if (this._aiQuota.isQuotaError(err)) return this._aiQuota.messageFor(err);
    const keys: Record<string, string> = {
      TRIP_NOT_FINISHED: 'trips.story.errors.notFinished',
      TRIP_STORY_NOT_ENOUGH_CONTENT: 'trips.story.errors.notEnough',
      TRIP_STORY_INVALID_PHOTO: 'trips.story.errors.invalidPhoto',
      TRIP_STORY_PHOTO_UNAVAILABLE: 'trips.story.errors.photoUnavailable',
      TRIP_STORY_ALREADY_WRITTEN: 'trips.story.errors.alreadyWritten',
      JOURNAL_GENERATION_LIMIT: `blog.ai.limit.${body?.reason === 'weekly' ? 'weekly' : 'daily'}`,
      JOURNAL_GENERATION_RUNNING: 'blog.ai.errors.running',
      AI_DISABLED: 'trips.story.errors.busy',
      AI_UNAVAILABLE: 'trips.story.errors.busy',
    };
    const key = keys[body?.code ?? ''] ?? (err?.status === 503 ? 'trips.story.errors.busy' : fallbackKey);
    return this._transloco.translate(key);
  }
}
