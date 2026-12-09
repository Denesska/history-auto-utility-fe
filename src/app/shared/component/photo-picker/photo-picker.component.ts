import {
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnDestroy,
  Output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  imageOutline,
  informationCircleOutline,
} from 'ionicons/icons';
import { FormFieldComponent } from '@hau/shared/component/form-field/form-field.component';
import { ImageSourcePickerComponent } from '@hau/shared/component/image-source-picker/image-source-picker.component';
import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import {
  readAsDataUrl,
  resizeImage,
} from '@hau/shared/utils/image-resize.util';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

export interface PhotoPickerItem {
  id?: number; // present only for photos already saved server-side
  url: string; // preview URL — data: URL for a not-yet-uploaded file, server URL otherwise
  file?: File; // present only for newly selected, not-yet-uploaded files
  isDefault: boolean;
  caption?: string; // only edited when the picker is given `captionLabelKey`
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** A file that's been picked but hasn't been decoded into a thumbnail yet. */
interface PendingTile {
  id: number;
  /** The one being decoded right now — the others are queued behind it. */
  active: boolean;
}

/**
 * Shared photo gallery: upload (tap the add tile (camera or gallery) or drag & drop),
 * click-to-set-main-photo, remove — the same interaction used for car photos,
 * now also used by the blog/Jurnal cover+gallery. Parent owns the `photos`
 * array and any persistence (upload/delete API calls); this component only
 * manages the local list and which entry is flagged `isDefault`.
 *
 * Everything between "the user tapped add" and "the thumbnail is on screen" is
 * accounted for in the grid, because on a phone that stretch is seconds long,
 * not milliseconds: one placeholder tile per picked file appears as soon as the picker reports back,
 * and each turns into its thumbnail as it's decoded. Files are processed one at
 * a time on purpose — decoding several 12 MP photos at once is what used to
 * lock the UI up until the whole batch landed at once.
 */
@Component({
  selector: 'app-photo-picker',
  standalone: true,
  templateUrl: './photo-picker.component.html',
  styleUrls: ['./photo-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [LoaderComponent, ImageSourcePickerComponent, FormFieldComponent, IonIcon, ImageUrlPipe, TranslocoPipe],
})
export class PhotoPickerComponent implements OnDestroy {
  @Input() photos: PhotoPickerItem[] = [];
  @Input() maxPhotos = 20;
  /** Shows a hint that photos can be dragged into nearby rich-text content (e.g. the Jurnal editor). */
  @Input() dragHint = false;
  /** When set (a translation key), each uploaded photo gets a button under it that emits `(use)`. */
  @Input() useLabelKey: string | null = null;
  /** Photos for which this returns true show `usedLabelKey` instead, so the button reads as a way back. */
  @Input() isUsed: ((photo: PhotoPickerItem) => boolean) | null = null;
  @Input() usedLabelKey: string | null = null;
  /** When set (a translation key), photos are listed one per row, each with a caption field. */
  @Input() captionLabelKey: string | null = null;
  @Input() captionPlaceholderKey: string | null = null;

  @Output() photosChange = new EventEmitter<PhotoPickerItem[]>();
  /** Fires with the removed item so the parent can delete it server-side if it was already persisted (has an `id`). */
  @Output() removed = new EventEmitter<PhotoPickerItem>();
  /** The `useLabelKey` button of a photo was pressed. */
  @Output() use = new EventEmitter<PhotoPickerItem>();

  /** Enter was pressed in a photo's caption field. */
  @Output() captionSubmit = new EventEmitter<PhotoPickerItem>();

  errorMessage = '';

  /** Placeholder tiles standing in for picked-but-not-yet-decoded files. */
  protected pending: PendingTile[] = [];

  private _tileId = 0;
  private _queue: { file: File; tile: PendingTile }[] = [];
  private _draining = false;
  private _batchTotal = 0;
  private _batchDone = 0;

  constructor(
    private readonly _transloco: TranslocoService,
    private readonly _cdr: ChangeDetectorRef,
  ) {
    addIcons({ addOutline, imageOutline, informationCircleOutline });
  }

  ngOnDestroy(): void {
    this._queue = [];
  }

  /** Counts the tiles already on their way, so the limit can't be overshot. */
  get canAddMore(): boolean {
    return this.slotsUsed < this.maxPhotos;
  }

  get slotsUsed(): number {
    return this.photos.length + this.pending.length;
  }

  get showDragHint(): boolean {
    return this.dragHint && this.photos.some(p => this.canDrag(p));
  }

  protected get isProcessing(): boolean {
    return this._batchTotal > 0;
  }

  protected get processingLabel(): string {
    return this._batchTotal > 1
      ? this._transloco.translate('shared.photoPicker.processingCount', {
          done: Math.min(this._batchDone + 1, this._batchTotal),
          total: this._batchTotal,
        })
      : this._transloco.translate('shared.photoPicker.processing');
  }

  // ── Picking ────────────────────────────────────────────────────────────────

  onFilesSelected(files: File[]): void {
    this._addFiles(files);
  }

  // ── The grid ───────────────────────────────────────────────────────────────

  // Only already-uploaded photos (no pending `file`) carry a stable URL that's
  // safe to drop into other content (e.g. the Jurnal text editor) — a
  // not-yet-saved local preview can't be dragged out.
  canDrag(photo: PhotoPickerItem): boolean {
    return !photo.file;
  }

  onPhotoDragStart(event: DragEvent, photo: PhotoPickerItem): void {
    if (!this.canDrag(photo)) {
      event.preventDefault();
      return;
    }
    const url = new ImageUrlPipe().transform(photo.url);
    event.dataTransfer?.setData('text/uri-list', url);
    event.dataTransfer?.setData('text/plain', url);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy';
  }

  setCaption(index: number, event: Event): void {
    const caption = (event.target as HTMLInputElement).value;
    this._emit(this.photos.map((p, i) => (i === index ? { ...p, caption } : p)));
  }

  submitCaption(index: number, event: Event): void {
    event.preventDefault();
    // Closes the phone keyboard, so the result is visible.
    (event.target as HTMLInputElement).blur();
    this.captionSubmit.emit(this.photos[index]);
  }

  useAction(photo: PhotoPickerItem, event: Event): void {
    event.stopPropagation();
    this.use.emit(photo);
  }

  setDefault(index: number): void {
    const next = this.photos.map((p, i) => ({ ...p, isDefault: i === index }));
    this._emit(next);
  }

  removePhoto(index: number, event: Event): void {
    event.stopPropagation();
    const photo = this.photos[index];
    const wasDefault = photo.isDefault;
    const next = this.photos
      .slice(0, index)
      .concat(this.photos.slice(index + 1));
    if (wasDefault && next.length > 0)
      next[0] = { ...next[0], isDefault: true };

    this._emit(next);
    this.removed.emit(photo);
  }

  // ── Intake pipeline ────────────────────────────────────────────────────────

  private _addFiles(files: File[]): void {
    this.errorMessage = '';
    const remaining = this.maxPhotos - this.slotsUsed;

    if (remaining <= 0) {
      this.errorMessage = this._transloco.translate(
        'shared.photoPicker.limitReached',
        { max: this.maxPhotos },
      );
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      this.errorMessage = this._transloco.translate(
        'shared.photoPicker.partialAdded',
        { added: toProcess.length, max: this.maxPhotos },
      );
    }

    // Validate up front so the grid only ever shows a placeholder for a file
    // that will actually become a thumbnail.
    const accepted: File[] = [];
    for (const file of toProcess) {
      if (!file.type.match(/\/(jpg|jpeg|png|gif|webp)$/)) {
        this.errorMessage = this._transloco.translate(
          'shared.photoPicker.invalidType',
        );
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        this.errorMessage = this._transloco.translate(
          'shared.photoPicker.tooLarge',
        );
        continue;
      }
      accepted.push(file);
    }

    if (accepted.length === 0) {
      return;
    }

    const tiles = accepted.map<PendingTile>(() => ({
      id: ++this._tileId,
      active: false,
    }));
    this.pending = [...this.pending, ...tiles];
    this._batchTotal += accepted.length;
    accepted.forEach((file, i) => this._queue.push({ file, tile: tiles[i] }));

    void this._drain();
  }

  /**
   * Works the queue one file at a time, giving the browser a frame to paint
   * between steps — that is what keeps the busy tile animating and lets each
   * photo appear the moment it is ready instead of the batch arriving at once.
   */
  private async _drain(): Promise<void> {
    if (this._draining) return;
    this._draining = true;

    try {
      while (this._queue.length > 0) {
        const job = this._queue[0];
        job.tile.active = true;
        // Every state change here happens outside a template event handler, so
        // the view has to be marked itself — it also keeps the busy states
        // honest if a host ever puts this picker under OnPush.
        this._cdr.markForCheck();
        await this._paint();

        try {
          const resized = await resizeImage(job.file, 1920, 0.8);
          const url = await readAsDataUrl(resized);
          this._emit([
            ...this.photos,
            { file: resized, url, isDefault: this.photos.length === 0 },
          ]);
        } catch {
          this.errorMessage = this._transloco.translate(
            'shared.photoPicker.readFailed',
          );
        }

        this._queue.shift();
        this.pending = this.pending.filter(t => t !== job.tile);
        this._batchDone++;
        if (this._queue.length === 0) {
          this._batchTotal = 0;
          this._batchDone = 0;
        }
        this._cdr.markForCheck();
        await this._paint();
      }
    } finally {
      this._draining = false;
    }
  }

  /** Resolves once the browser has had a chance to paint the current state. */
  private _paint(): Promise<void> {
    return new Promise(resolve => {
      let settled = false;
      const done = (): void => {
        if (settled) return;
        settled = true;
        resolve();
      };
      requestAnimationFrame(() => requestAnimationFrame(done));
      // rAF doesn't fire while the WebView is backgrounded (which is where it
      // is while the OS picker is up) — never strand the queue on it.
      setTimeout(done, 120);
    });
  }

  private _emit(next: PhotoPickerItem[]): void {
    this.photos = next;
    this.photosChange.emit(next);
  }
}
