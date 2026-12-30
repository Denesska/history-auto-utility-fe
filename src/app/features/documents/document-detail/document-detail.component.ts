import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { DecimalPipe } from '@angular/common';
import {
  Component,
  inject,
  OnDestroy,
  OnInit,
  TemplateRef,
  ViewChild,
  ChangeDetectionStrategy,
  DestroyRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { CarDto, DocumentDto } from '@hau/autogenapi/models';
import {
  DocStatus,
  calcDocStatus,
  coverageChainFor,
} from '@hau/shared/utils/document-status.util';
import { formatDate } from '@hau/shared/utils/formatting.util';
import { CoverageBarComponent } from '@hau/shared/component/coverage-bar/coverage-bar.component';
import {
  DOC_TYPE_CONFIG,
  docLabelKey,
} from '@hau/shared/config/document-type.config';
import { FeatureService } from '@hau/core/features/feature.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { SupplierApiService, SupplierDto, WithSupplierId } from '@hau/features/supplier';
import {
  countryNameKey,
  isForeignVignette,
  vignetteCountryOf,
} from '@hau/shared/config/vignette-country.config';
import { CountryTagComponent } from '@hau/shared/component/country-flag/country-tag.component';
import { DocumentsFacade } from '@hau/features/documents/state/documents.facade';
import {
  BreadcrumbComponent,
  BreadcrumbItem,
} from '@hau/shared/component/breadcrumb/breadcrumb.component';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { LoaderComponent } from '@hau/shared/component/loader/loader.component';
import { DocumentFileService } from '@hau/core/document-file.service';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import {
  IonContent,
  IonIcon,
  NavController,
  ToastController,
  ViewWillEnter,
  ViewWillLeave,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowBackOutline,
  createOutline,
  trashOutline,
  calendarOutline,
  carOutline,
  shieldCheckmarkOutline,
  shieldOutline,
  documentTextOutline,
  cloudDownloadOutline,
  businessOutline,
  cardOutline,
  personOutline,
  idCardOutline,
  documentOutline,
  chevronForwardOutline,
  clipboardOutline,
  trailSignOutline,
  cashOutline,
  checkmarkCircle,
  openOutline,
} from 'ionicons/icons';
import { combineLatest, EMPTY, switchMap, take } from 'rxjs';
import { customDocTitle } from '@hau/shared/utils/other-document.util';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

export interface DocumentDetailVm {
  doc: DocumentDto;
  car: CarDto | undefined;
  /** `ended` = a travel vignette past its end date — expected, so shown neutrally rather than as "expired". */
  status: DocStatus | 'ended';
  /** Vignettes only: the country it's valid in. */
  country: string | null;
  daysLeft: number | null;
  typeLabel: string;
  /** What the document is called: the user's title for OTHER, else the type label. */
  name: string;
  typeIcon: string;
  typeColor: string;
  carLabel: string;
  fileSizeLabel: string | null;
  isPdf: boolean;
  isImage: boolean;
  isActive: boolean;
  supplierName: string | null;
  /** Set when the doc is in a combined coverage chain and another document takes over after it. */
  coverage: {
    segments: { startPct: number; endPct: number }[];
    progressPercent: number;
    docCount: number;
    handoffDate: string;
    end: string;
    daysLeft: number;
    state: 'ok' | 'warning' | 'overdue';
  } | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

@Component({
  selector: 'app-document-detail',
  templateUrl: 'document-detail.component.html',
  styleUrls: ['./document-detail.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    LoaderComponent,
    IonContent,
    IonIcon,
    LocalDatePipe,
    DecimalPipe,
    TranslocoPipe,
    BreadcrumbComponent,
    CountryTagComponent,
    CoverageBarComponent,
  ],
})
export class DocumentDetailComponent
  implements OnInit, OnDestroy, ViewWillEnter, ViewWillLeave
{
  private readonly _destroyRef = inject(DestroyRef);
  vm: DocumentDetailVm | null = null;
  readonly countryNameKey = countryNameKey;
  loading = true;
  deleting = false;
  downloading = false;
  showFilePreview = false;
  filePreviewUrl: SafeResourceUrl | null = null;
  rawFileUrl = '';
  fileUnavailable = false;
  private _suppliers: SupplierDto[] = [];
  private readonly _sessionContext = inject(SessionContextService);
  private readonly _featureService = inject(FeatureService);
  private readonly _photoViewer = inject(PhotoViewerService);
  private _lastDoc: DocumentDto | null = null;
  private _lastCars: CarDto[] = [];

  @ViewChild('headerActionsTpl')
  private _headerActionsTpl!: TemplateRef<unknown>;

  private _viewActive = false;
  private _fileLinkLoadedFor: number | null = null;

  private readonly _desktopPreviewQuery =
    window.matchMedia('(min-width: 900px)');
  private readonly _onPreviewBreakpointChange = (): void => {
    this.showFilePreview = this._desktopPreviewQuery.matches;
  };

  private readonly _navHistory = inject(NavigationHistoryService);

  constructor(
    private readonly _facade: DocumentsFacade,
    private readonly _route: ActivatedRoute,
    private readonly _router: Router,
    private readonly _nav: NavController,
    private readonly _sanitizer: DomSanitizer,
    private readonly _transloco: TranslocoService,
    private readonly _headerActions: HeaderActionsService,
    private readonly _documentFile: DocumentFileService,
    private readonly _toastCtrl: ToastController,
    private readonly _supplierApi: SupplierApiService,
  ) {
    addIcons({
      arrowBackOutline,
      createOutline,
      trashOutline,
      calendarOutline,
      carOutline,
      shieldCheckmarkOutline,
      shieldOutline,
      documentTextOutline,
      cloudDownloadOutline,
      businessOutline,
      cardOutline,
      personOutline,
      idCardOutline,
      documentOutline,
      chevronForwardOutline,
      clipboardOutline,
      trailSignOutline,
      cashOutline,
      checkmarkCircle,
    });
  }

  ngOnInit(): void {
    this.showFilePreview = this._desktopPreviewQuery.matches;
    this._desktopPreviewQuery.addEventListener(
      'change',
      this._onPreviewBreakpointChange,
    );

    // Suppliers are business-only: in personal there is no supplier info to show and GET /supplier would 403.
    if (this._sessionContext.isBusiness()) {
      this._featureService
        .isEnabled$('supplier')
        .pipe(
          switchMap(on => (on ? this._supplierApi.getAll() : EMPTY)),
          takeUntilDestroyed(this._destroyRef),
        )
        .subscribe({
          next: suppliers => {
            this._suppliers = suppliers;
            if (this._lastDoc)
              this.vm = this.buildVm(this._lastDoc, this._lastCars);
          },
          error: () => {},
        });
    }

    const id = Number(this._route.snapshot.paramMap.get('id'));

    combineLatest([
      this._facade.cars$,
      this._facade.documents$,
      this._facade.loading$,
    ])
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(([cars, docs, loading]) => {
        this.loading = loading;
        const doc = docs.find(d => d.id === id);
        if (doc) {
          this._lastDoc = doc;
          this._lastCars = cars;
          this._lastDocs = docs;
          this.vm = this.buildVm(doc, cars);
          this._pushHeaderTitle();
          if (doc.file_url) this._loadFileLink(doc.id);
        } else if (!loading && docs.length > 0) {
          void this._router.navigate(['/main/documents']);
        }
      });

    this._facade.loadAll();
  }

  ngOnDestroy(): void {
    this._desktopPreviewQuery.removeEventListener(
      'change',
      this._onPreviewBreakpointChange,
    );
  }

  // IonicRouteStrategy caches routed pages, so ngOnDestroy doesn't reliably
  // fire on back-navigation — these Ionic lifecycle hooks do.
  ionViewWillEnter(): void {
    this._viewActive = true;
    this._headerActions.set(this._headerActionsTpl);
    this._pushHeaderTitle();
  }

  ionViewWillLeave(): void {
    this._viewActive = false;
    this._headerActions.clear();
    this._headerActions.clearTitle();
  }

  private _pushHeaderTitle(): void {
    if (!this._viewActive) return;
    this._headerActions.setTitle(this.vm?.name ?? null);
  }

  get breadcrumbItems(): BreadcrumbItem[] {
    return [
      {
        label: this._transloco.translate('documents.title'),
        action: () => this.goBack(),
      },
      { label: this.vm?.name ?? '' },
    ];
  }

  private buildVm(doc: DocumentDto, cars: CarDto[]): DocumentDetailVm {
    const car = cars.find(c => c.id === doc.car_id);
    const cfg = DOC_TYPE_CONFIG[doc.document_type];
    const { status: rawStatus, daysLeft } = calcDocStatus(
      doc.expiry_date,
      doc.issue_date,
    );
    const foreign = isForeignVignette(doc);
    const status = !foreign
      ? rawStatus
      : rawStatus === 'expired'
        ? 'ended'
        : rawStatus === 'expiring'
          ? 'valid'
          : rawStatus;
    const ext = doc.file_name?.split('.').pop()?.toLowerCase() ?? '';
    const supplierId = (doc as WithSupplierId<DocumentDto>).supplier_id;
    const supplier = supplierId
      ? this._suppliers.find(s => s.id === supplierId)
      : null;
    const typeLabel = cfg
      ? this._transloco.translate(docLabelKey(doc))
      : doc.document_type;
    return {
      doc,
      car,
      status,
      daysLeft,
      country: vignetteCountryOf(doc),
      typeLabel,
      name: customDocTitle(doc) ?? typeLabel,
      typeIcon: cfg?.icon ?? 'document-outline',
      typeColor: cfg?.color ?? 'slate',
      carLabel: car
        ? `${car.make} ${car.model}`
        : doc.car_id == null
          ? this._transloco.translate('documents.noCar')
          : '—',
      fileSizeLabel: doc.file_size ? formatBytes(doc.file_size) : null,
      isPdf: ext === 'pdf',
      isImage: ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext),
      isActive: doc.is_active !== false,
      supplierName: supplier?.name ?? null,
      coverage: this.buildCoverage(doc),
    };
  }

  /**
   * The document's own `file_url` is signed when the document is read and goes
   * stale in cached state, so the preview asks for a fresh link instead — once
   * per document, when the view resolves.
   */
  private _loadFileLink(docId: number): void {
    if (this._fileLinkLoadedFor === docId) return;
    this._fileLinkLoadedFor = docId;
    this.filePreviewUrl = null;
    this.fileUnavailable = false;

    this._documentFile
      .getLink(docId, 'inline')
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: link => {
          const url = this.vm?.isPdf
            ? `${link.url.split('#')[0]}#view=FitH`
            : link.url;
          this.filePreviewUrl =
            this._sanitizer.bypassSecurityTrustResourceUrl(url);
          this.rawFileUrl = link.url;
        },
        error: () => {
          this.fileUnavailable = true;
        },
      });
  }

  downloadFile(): void {
    if (!this.vm || this.downloading) return;
    this.downloading = true;
    this._documentFile
      .download(this.vm.doc.id)
      .pipe(take(1), takeUntilDestroyed(this._destroyRef))
      .subscribe({
        next: () => {
          this.downloading = false;
        },
        error: () => {
          this.downloading = false;
          this.fileUnavailable = true;
          void this._showFileError();
        },
      });
  }

  /** Opens the file full-screen — the in-app browser on native, a new tab on the web. */
  openFile(): void {
    if (!this.vm) return;
    this._documentFile
      .open(this.vm.doc.id)
      .pipe(take(1), takeUntilDestroyed(this._destroyRef))
      .subscribe({
        error: () => {
          this.fileUnavailable = true;
          void this._showFileError();
        },
      });
  }

  /** Image previews (not PDFs) open in the shared fullscreen photo viewer — zoomable, same as everywhere else. */
  openImagePreview(): void {
    if (!this.rawFileUrl) return;
    this._photoViewer.open([this.rawFileUrl], 0, this.vm?.doc.file_name ?? 'Document');
  }

  private async _showFileError(): Promise<void> {
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('documents.detail.fileUnavailable'),
      duration: 3000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }

  private _lastDocs: DocumentDto[] = [];

  private buildCoverage(doc: DocumentDto): DocumentDetailVm['coverage'] {
    const chain = coverageChainFor(
      doc,
      this._lastDocs.filter(d => d.car_id === doc.car_id),
    );
    if (!chain || !chain.isCombined || chain.last.id === doc.id) return null;
    const { status } = calcDocStatus(
      chain.last.expiry_date,
      chain.anchor.issue_date,
    );
    return {
      segments: chain.segments.map(s => ({
        startPct: s.startPct,
        endPct: s.endPct,
      })),
      progressPercent: chain.progressPercent ?? 0,
      docCount: chain.docs.length,
      handoffDate: chain.anchor.expiry_date!,
      end: chain.last.expiry_date!,
      daysLeft: chain.daysLeft,
      state:
        status === 'expired' ? 'overdue' : status === 'expiring' ? 'warning' : 'ok',
    };
  }

  get coverageNote(): string | null {
    const c = this.vm?.coverage;
    if (!c || c.daysLeft < 0) return null;
    const date = formatDate(c.end);
    return this._transloco.translate(
      c.daysLeft === 1
        ? 'documents.detail.coverage.totalOne'
        : 'documents.detail.coverage.total',
      { days: c.daysLeft, date },
    );
  }

  get expiryDaysNote(): string | null {
    if (
      !this.vm ||
      this.vm.daysLeft === null ||
      this.vm.status === 'no-expiry'
    ) {
      return null;
    }

    const { daysLeft, status } = this.vm;

    if (status === 'expired' || status === 'ended') {
      const daysAgo = Math.abs(daysLeft);
      if (daysAgo === 1) {
        return this._transloco.translate('documents.detail.daysExpiredOne');
      }
      return this._transloco.translate('documents.detail.daysExpired', {
        count: daysAgo,
      });
    }

    if (daysLeft === 1) {
      return this._transloco.translate('documents.detail.daysRemainingOne');
    }
    return this._transloco.translate('documents.detail.daysRemaining', {
      count: daysLeft,
    });
  }

  navigateToEdit(): void {
    void this._router.navigate([`/main/documents/${this.vm!.doc.id}/edit`]);
  }

  deleteDocument(): void {
    if (!this.vm || this.deleting) return;
    this.deleting = true;
    this._facade.deleteDocument(this.vm.doc.id);
    this._navHistory.backAfterDelete();
  }

  goBack(): void {
    this._navHistory.back();
  }
}
