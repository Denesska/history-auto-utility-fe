import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { DecimalPipe } from '@angular/common';
import {
  inject,
  Component,
  OnInit,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import {
  BreadcrumbComponent,
  BreadcrumbItem,
} from '@hau/shared/component/breadcrumb/breadcrumb.component';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import {
  AlertController,
  IonContent,
  IonIcon,
  NavController,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  arrowBackOutline,
  arrowForwardOutline,
  createOutline,
  trashOutline,
  constructOutline,
  mapOutline,
  waterOutline,
  carOutline, copyOutline, eyeOffOutline,
} from 'ionicons/icons';
import { BlogEntryDto, BlogImageDto, BlogSeriesPartDto } from '@hau/autogenapi/models';
import { BlogFacade } from '@hau/features/blog/state/blog.facade';
import {
  VehicleEntryCategory,
  VEHICLE_ENTRY_CATEGORY_LABELS,
} from '@hau/features/blog/models/blog.model';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { filter, take } from 'rxjs';
import { JournalReaderService } from '../data/journal-reader.service';
import { JournalArticleComponent } from '../components/journal-article/journal-article.component';
import { docImageSources, readingMinutes, toStoredSrc } from '../content/journal-content';

@Component({
  selector: 'app-blog-entry-view',
  templateUrl: 'blog-entry-view.component.html',
  styleUrls: ['./blog-entry-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    IonContent,
    IonIcon,
    LocalDatePipe,
    DecimalPipe,
    TranslocoPipe,
    BreadcrumbComponent,
    ImageUrlPipe,
    LoaderComponent,
    JournalArticleComponent,
  ],
})
export class BlogEntryViewComponent
  implements OnInit, ViewWillEnter, ViewWillLeave
{
  private readonly _destroyRef = inject(DestroyRef);
  readonly VEHICLE_ENTRY_CATEGORY_LABELS = VEHICLE_ENTRY_CATEGORY_LABELS;

  entry: BlogEntryDto | null = null;
  loading = true;
  deleting = false;
  /** Photos of the entry that are neither the cover nor already placed in the story. */
  galleryImages: BlogImageDto[] = [];
  minutes = 1;
  coverCaption: string | null = null;
  /** False when the author put the cover inside the story: it is not shown a second time on top. */
  showCover = false;

  @ViewChild('headerActionsTpl')
  private _headerActionsTpl!: TemplateRef<unknown>;

  private _viewActive = false;
  private _id = 0;

  private readonly _navHistory = inject(NavigationHistoryService);
  private readonly _photoViewer = inject(PhotoViewerService);
  private readonly _route = inject(ActivatedRoute);
  private readonly _navCtrl = inject(NavController);
  private readonly _blogFacade = inject(BlogFacade);
  readonly reader = inject(JournalReaderService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _headerActions = inject(HeaderActionsService);
  private readonly _alertCtrl = inject(AlertController);

  constructor() {
    addIcons({ copyOutline, eyeOffOutline,
      addOutline,
      arrowBackOutline,
      arrowForwardOutline,
      createOutline,
      trashOutline,
      constructOutline,
      mapOutline,
      waterOutline,
      carOutline,
    });
  }

  ngOnInit(): void {
    this._id = Number(this._route.snapshot.paramMap.get('id'));
    // The store holds one "current entry", shared by every cached page — only take our own.
    this._blogFacade.entry$
      .pipe(
        filter((entry): entry is BlogEntryDto => entry?.id === this._id),
        takeUntilDestroyed(this._destroyRef),
      )
      .subscribe(entry => this._show(entry));
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    this._viewActive = true;
    this._headerActions.set(this._headerActionsTpl);
    this._pushHeaderTitle();
    // Reloaded on every visit: a new part of the series may have been written meanwhile.
    this.loading = !this.entry;
    this._blogFacade
      .loadEntry(this._id)
      .pipe(take(1), takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: () => (this.loading = false),
        error: () => {
          this.loading = false;
          this.entry = null;
        },
      });
  }

  ionViewWillLeave(): void {
    this._viewActive = false;
    this._headerActions.clear();
    this._headerActions.clearTitle();
  }

  private _show(entry: BlogEntryDto): void {
    this.entry = entry;
    this.loading = false;
    const placed = new Set(docImageSources(entry.content_json));
    const cover = entry.cover_image_url;
    this.galleryImages = entry.images.filter(img => img.url !== cover && !placed.has(toStoredSrc(img.url)));
    this.minutes = readingMinutes(entry.content);
    this.showCover = !!cover && !placed.has(toStoredSrc(cover));
    this.coverCaption = entry.images.find(img => img.url === cover)?.caption ?? null;
    this._pushHeaderTitle();
  }

  private _pushHeaderTitle(): void {
    if (!this._viewActive) return;
    this._headerActions.setTitle(this.entry?.title ?? null);
  }

  // ── Series ───────────────────────────────────────────────────────
  get parts(): BlogSeriesPartDto[] {
    return this.entry?.series_parts ?? [];
  }
  get partNumber(): number {
    return this.parts.findIndex(p => p.id === this.entry?.id) + 1;
  }
  get previousPart(): BlogSeriesPartDto | null {
    return this.parts[this.partNumber - 2] ?? null;
  }
  get nextPart(): BlogSeriesPartDto | null {
    return this.partNumber > 0 ? (this.parts[this.partNumber] ?? null) : null;
  }

  openPart(id: number): void {
    if (id === this.entry?.id) return;
    void this._navCtrl.navigateForward(`/main/blog/${id}`, { animated: false });
  }

  writeNextPart(): void {
    const entry = this.entry;
    if (!entry?.car_id || !entry.series_id) return;
    void this._navCtrl.navigateForward(['/main/blog/new'], {
      queryParams: { category: 'VEHICLE', carId: entry.car_id, seriesId: entry.series_id },
      animated: false,
    });
  }

  // ── Photos ───────────────────────────────────────────────────────
  /** Cover + remaining gallery, in the order they are displayed — what the viewer swipes through. */
  private get _viewerPhotos(): string[] {
    const cover = this.entry?.cover_image_url;
    const gallery = this.galleryImages.map(img => img.url);
    return cover ? [cover, ...gallery] : gallery;
  }

  private get _viewerCaptions(): string[] {
    const captions = new Map(this.entry?.images.map(img => [img.url, img.caption ?? '']));
    return this._viewerPhotos.map(url => captions.get(url) ?? '');
  }

  openCoverPhoto(): void {
    this._photoViewer.open(this._viewerPhotos, 0, this.entry?.title ?? 'Photo', this._viewerCaptions);
  }

  openGalleryPhoto(index: number): void {
    const offset = this.entry?.cover_image_url ? 1 : 0;
    this._photoViewer.open(this._viewerPhotos, offset + index, this.entry?.title ?? 'Photo', this._viewerCaptions);
  }

  // ── Navigation + actions ─────────────────────────────────────────
  get breadcrumbItems(): BreadcrumbItem[] {
    return [
      {
        label: this._transloco.translate('blog.title'),
        action: () => this.navigateToBlog(),
      },
      {
        label: this._transloco.translate(
          this.entry?.category === 'VEHICLE' ? 'blog.tabs.vehicle' : 'blog.tabs.personal',
        ),
        action: () => this.navigateToBlog(),
      },
      { label: this.entry?.title ?? '' },
    ];
  }

  navigateToBlog(): void {
    this._navHistory.back({ fallback: '/main/blog' });
  }

  editCopy(): void {
    if (this.entry) void this.reader.editCopy(this.entry.id);
  }

  removeFromJournal(): void {
    const entry = this.entry;
    if (!entry) return;
    void this.reader.confirmRemove(entry.id, () => {
      this._blogFacade.loadEntries();
      this.navigateToBlog();
    });
  }

  addBack(): void {
    const entry = this.entry;
    if (!entry) return;
    this.reader.addBack(entry.id, () => {
      this.entry = { ...entry, is_hidden: false };
      this._blogFacade.loadEntries();
    });
  }

  editEntry(): void {
    if (!this.entry) return;
    void this._navCtrl.navigateForward(`/main/blog/${this.entry.id}/edit`, {
      animated: false,
    });
  }

  async confirmDelete(): Promise<void> {
    if (!this.entry) return;
    const alert = await this._alertCtrl.create({
      header: this._transloco.translate('blog.deleteAlert.header'),
      message: this._transloco.translate('blog.deleteAlert.message'),
      buttons: [
        { text: this._transloco.translate('common.cancel'), role: 'cancel' },
        {
          text: this._transloco.translate('common.delete'),
          role: 'destructive',
          handler: () => this._deleteEntry(),
        },
      ],
    });
    await alert.present();
  }

  private _deleteEntry(): void {
    if (!this.entry) return;
    this.deleting = true;
    this._blogFacade
      .deleteEntry(this.entry.id)
      .pipe(take(1))
      .subscribe({
        next: () => this.navigateToBlog(),
        error: () => {
          this.deleting = false;
        },
      });
  }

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
}
