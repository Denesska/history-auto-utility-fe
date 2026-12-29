import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnDestroy,
  OnInit,
  Output,
  Renderer2,
  inject,
  signal,
} from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { checkmarkCircle, closeOutline, shareSocialOutline } from 'ionicons/icons';
import { firstValueFrom } from 'rxjs';
import { PhotoShareService } from '@hau/core/share/photo-share.service';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { TripPhoto } from '../trips.model';
import { TripsService } from '../trips.service';
import { MAX_SHARED_PHOTOS, initialSelection, toSharePhotos, toggleSelection } from './trip-share-photos.util';
import { ImageFallbackDirective } from '@hau/shared/directive/image-fallback.directive';

/** "Share photos": pick which of the trip's memory photos to send, then hand them to the OS share sheet. */
@Component({
  selector: 'app-trip-share-photos-panel',
  templateUrl: 'trip-share-photos-panel.component.html',
  // Same photo grid and footer as the story panel: its stylesheet is used as is.
  styleUrls: ['../trip-story-panel/trip-story-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [ImageFallbackDirective, IonIcon, IonSpinner, TranslocoPipe, FullscreenPanelComponent],
})
export class TripSharePhotosPanelComponent implements OnInit, OnDestroy {
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _share = inject(PhotoShareService);
  private readonly _tripsService = inject(TripsService);

  @Input({ required: true }) tripId!: number;
  @Input({ required: true }) tripName!: string;
  @Input({ required: true }) photos: TripPhoto[] = [];

  @Output() readonly closed = new EventEmitter<void>();

  readonly maxPhotos = MAX_SHARED_PHOTOS;
  readonly busy = this._share.busy;
  readonly selectedIds = signal<number[]>([]);
  readonly progress = signal<{ done: number; total: number } | null>(null);

  constructor() {
    addIcons({ checkmarkCircle, closeOutline, shareSocialOutline });
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header: move the host to <body> (same as the story panel).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);
    this.selectedIds.set(initialSelection(this.photos.map(p => p.id)));
  }

  ngOnDestroy(): void {
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  isSelected(id: number): boolean {
    return this.selectedIds().includes(id);
  }

  toggle(id: number): void {
    this.selectedIds.set(toggleSelection(this.selectedIds(), id));
  }

  async share(): Promise<void> {
    if (this.busy()) return;
    const chosen = this.photos.filter(p => this.isSelected(p.id));
    if (!chosen.length) return;
    const result = await this._share.shareWithFeedback({
      photos: toSharePhotos(chosen, this.tripName),
      refresh: async () => toSharePhotos(await firstValueFrom(this._tripsService.getTripPhotos(this.tripId)), this.tripName),
      onProgress: (done, total) => this.progress.set({ done, total }),
    });
    this.progress.set(null);
    if (result.status === 'shared' || result.status === 'downloaded') this.close();
  }

  close(): void {
    this.closed.emit();
  }
}
