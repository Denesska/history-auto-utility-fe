import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  Renderer2,
  signal,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { closeOutline, createOutline, locationOutline, speedometerOutline, star, starOutline, triangleOutline } from 'ionicons/icons';
import { TranslocoPipe } from '@jsverse/transloco';
import { intlLocale } from '@hau/shared/utils/locale.util';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import { tripCategoryConfig } from '../trip-categories.config';
import { Trip, TripExpense, TripMoment, TripPhoto } from '../trips.model';
import { formatAltitude, formatSpeed, formatTripDay, formatTripTime, localDayOf } from '../trips.util';
import { firstValueFrom } from 'rxjs';
import { TripsService } from '../trips.service';
import { toSharePhotos } from '../trip-share-photos-panel/trip-share-photos.util';
import { ImageFallbackDirective } from '@hau/shared/directive/image-fallback.directive';

interface ViewPhoto {
  id: number;
  url: string;
  thumb: string;
}

interface ViewExpenseLink {
  expense: TripExpense;
  icon: string;
  colorVar: string;
  tintVar: string;
  amount: string;
}

function formatAmount(amount: number, currency: string): string {
  return `${Number(amount).toLocaleString(intlLocale(), { maximumFractionDigits: 2 })} ${currency}`;
}

/**
 * Read-only view of one trip memory (opened by tapping a memory card of trip-detail).
 * Close in the start slot, edit (pencil) in the end slot; the pencil emits `edit` and the page
 * swaps this view for the edit panel. The linked expense emits `openExpense` so the page can
 * open that expense's edit panel.
 */
@Component({
  selector: 'app-trip-view-panel',
  templateUrl: 'trip-view-panel.component.html',
  styleUrls: ['./trip-view-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [ImageFallbackDirective, IonIcon, TranslocoPipe, FullscreenPanelComponent],
})
export class TripViewPanelComponent implements OnInit, OnChanges, OnDestroy {
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _viewer = inject(PhotoViewerService);
  private readonly _tripsService = inject(TripsService);

  @Input({ required: true }) trip!: Trip;
  @Input({ required: true }) moment!: TripMoment;
  /** Memory photos of the trip (`GET trip/:id/photos`). */
  @Input() photos: TripPhoto[] = [];

  @Output() readonly closed = new EventEmitter<void>();
  @Output() readonly edit = new EventEmitter<void>();
  @Output() readonly openExpense = new EventEmitter<TripExpense>();

  readonly viewPhotos = signal<ViewPhoto[]>([]);

  // Derived view data (rebuilt in ngOnChanges).
  title = '';
  date = '';
  place: string | null = null;
  stars: boolean[] = [];
  text: string | null = null;
  /** Live snapshot data (null when the memory has none). */
  altitude: string | null = null;
  speed: string | null = null;
  linked: ViewExpenseLink | null = null;

  constructor() {
    addIcons({ closeOutline, createOutline, locationOutline, speedometerOutline, star, starOutline, triangleOutline });
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header — move the host to <body> (same as the edit panels).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);
  }

  ngOnDestroy(): void {
    this._elRef.nativeElement.remove();
  }

  ngOnChanges(): void {
    this._build(this.moment);
  }

  openPhoto(index: number): void {
    const list = this.viewPhotos();
    this._viewer.open(
      list.map(p => p.url),
      index,
      this.title || 'Photo',
      [],
      {
        photos: list.map(p => ({ id: p.id, url: p.url, name: this.trip.name })),
        refresh: async () => toSharePhotos(await firstValueFrom(this._tripsService.getTripPhotos(this.trip.id)), this.trip.name),
      },
    );
  }

  private _when(iso: string, timeKnown: boolean | undefined): string {
    const time = formatTripTime(iso, timeKnown);
    return [formatTripDay(localDayOf(iso)), time].filter(Boolean).join(' · ');
  }

  private _build(m: TripMoment): void {
    this.title = m.text?.trim() ?? '';
    this.stars = m.rating ? [1, 2, 3, 4, 5].map(n => n <= m.rating!) : [];
    this.text = m.text?.trim() || null;
    this.date = this._when(m.happened_at, m.happened_time_known);
    this.place = m.location_name || null;
    this.altitude = m.altitude_m != null ? formatAltitude(m.altitude_m) : null;
    this.speed = m.speed_kmh != null ? formatSpeed(m.speed_kmh) : null;
    this.viewPhotos.set(
      this.photos.filter(p => p.context_type === 'trip_moment' && p.context_id === m.id).map(p => ({ id: p.id, url: p.url, thumb: p.thumb_url ?? p.url })),
    );
    const l = m.expense_id != null ? (this.trip.expenses ?? []).find(e => e.id === m.expense_id) : undefined;
    const cfg = l ? tripCategoryConfig(l.category) : null;
    this.linked =
      l && cfg
        ? { expense: l, icon: cfg.icon, colorVar: cfg.colorVar, tintVar: cfg.tintVar, amount: formatAmount(l.amount, l.currency) }
        : null;
  }
}
