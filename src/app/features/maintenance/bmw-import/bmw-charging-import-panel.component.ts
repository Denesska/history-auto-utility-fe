import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  OnDestroy,
  OnInit,
  Output,
  Renderer2,
  signal,
  computed,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { CarDto } from '@hau/autogenapi/models';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { IonIcon, IonSpinner, ToastController } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkOutline, closeOutline, cloudUploadOutline } from 'ionicons/icons';
import {
  BmwChargingCommitRow,
  BmwChargingImportService,
  BmwChargingPreview,
  BmwChargingPreviewRow,
  BmwMissingField,
} from './bmw-charging-import.service';

type Step = 'pick' | 'vin' | 'preview' | 'estimate';
type MissingChoice = 'estimate' | 'leave';

/**
 * Full-screen flow importing MyBMW charging sessions (xlsx) into ONE car's history:
 * pick file -> (VIN warning) -> preview/select rows -> (estimate-or-leave choice) -> commit.
 * Reparents itself to <body> like add-maintenance-panel (escapes the routed page's stacking context).
 */
@Component({
  selector: 'app-bmw-charging-import-panel',
  templateUrl: './bmw-charging-import-panel.component.html',
  styleUrls: ['./bmw-charging-import-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    TranslocoPipe,
    IonIcon,
    IonSpinner,
    FullscreenPanelComponent,
    FormFieldComponent,
  ],
})
export class BmwChargingImportPanelComponent implements OnInit, OnDestroy {
  @Input({ required: true }) car!: Pick<CarDto, 'id' | 'make' | 'model'>;
  /** A file already in hand (shared from MyBMW): skips the pick step and runs the preview right away. */
  @Input() initialFile: File | null = null;
  @Output() readonly closed = new EventEmitter<void>();
  /** Emitted after a successful commit (even when everything already existed). */
  @Output() readonly imported = new EventEmitter<{ created: number; skipped: number }>();

  protected readonly InputType = InputType;
  private readonly _api = inject(BmwChargingImportService);
  private readonly _transloco = inject(TranslocoService);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _renderer = inject(Renderer2);
  private readonly _elRef = inject(ElementRef<HTMLElement>);

  readonly step = signal<Step>('pick');
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly file = signal<File | null>(null);
  readonly preview = signal<BmwChargingPreview | null>(null);
  readonly selected = signal<ReadonlySet<number>>(new Set());
  readonly choice = signal<MissingChoice>('estimate');
  /** One toggle for the whole import (the manual form always offers it for fuel/charge entries). */
  readonly companyExpense = signal(false);
  readonly capacityControl = new FormControl<number | null>(null, [Validators.min(1)]);

  readonly rows = computed(() => this.preview()?.rows ?? []);
  readonly selectedRows = computed(() => this.rows().filter(r => this.selected().has(r.row_index)));
  readonly selectedMissingRows = computed(() => this.selectedRows().filter(r => r.missing.length > 0));
  /** Selected rows whose missing values cannot be estimated yet because the battery capacity is unknown. */
  readonly needsCapacity = computed(
    () =>
      this.preview()?.battery_capacity_kwh == null &&
      this.selectedMissingRows().some(r => r.missing.includes('energy_kwh') && r.estimated_energy_kwh == null),
  );
  readonly estimateTotals = computed(() => {
    let kwh = 0;
    let cost = 0;
    for (const r of this.selectedMissingRows()) {
      if (r.missing.includes('energy_kwh') && r.estimated_energy_kwh != null) kwh += r.estimated_energy_kwh;
      if (r.missing.includes('cost') && r.estimated_cost != null) cost += r.estimated_cost;
    }
    return { kwh, cost };
  });
  /** Losses over the selected rows that have the value (needs the car's battery capacity). */
  readonly lossSummary = computed(() => {
    const withLoss = this.selectedRows().filter(r => r.charging_loss_kwh != null);
    if (!withLoss.length) return null;
    const loss = withLoss.reduce((a, r) => a + (r.charging_loss_kwh ?? 0), 0);
    const wall = withLoss.reduce((a, r) => a + (r.energy_kwh ?? 0), 0);
    return { loss, pct: wall > 0 ? (loss / wall) * 100 : null };
  });
  /** Where the estimation basis comes from: the car's own capacity or the ratio derived from the file. */
  readonly basisFromCar = computed(() => {
    const p = this.preview();
    return p?.car_battery_capacity_kwh != null && p.battery_capacity_kwh === p.car_battery_capacity_kwh;
  });
  readonly selectableCount = computed(() => this.rows().filter(r => r.duplicate_of_record_id == null).length);

  constructor() {
    addIcons({ closeOutline, checkmarkOutline, cloudUploadOutline, alertCircleOutline });
  }

  ngOnInit(): void {
    this._renderer.appendChild(document.body, this._elRef.nativeElement);
    if (this.initialFile) this._loadPreview(this.initialFile);
  }

  ngOnDestroy(): void {
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  get carVinSuffix(): string | null {
    return this.preview()?.car_vin_suffix ?? null;
  }

  get panelTitleKey(): string {
    return 'maintenance.bmwImport.title';
  }

  /** Back = previous step inside the flow, close from the first one. */
  requestClose(): void {
    if (this.busy()) return;
    this.closed.emit();
  }

  back(): void {
    const s = this.step();
    if (s === 'estimate') this.step.set('preview');
    else if ((s === 'preview' || s === 'vin') && !this.initialFile) {
      this.step.set('pick');
      this.preview.set(null);
    } else this.requestClose();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    input.value = '';
    if (f) this._loadPreview(f);
  }

  private _loadPreview(f: File): void {
    this.file.set(f);
    this.error.set(null);
    this.busy.set(true);
    this._api.preview(f, this.car.id).subscribe({
      next: p => {
        this.busy.set(false);
        this.preview.set(p);
        this.selected.set(new Set(p.rows.filter(r => r.duplicate_of_record_id == null).map(r => r.row_index)));
        this.step.set(p.vin_mismatch ? 'vin' : 'preview');
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(this._errorMessage(e));
      },
    });
  }

  continueDespiteVin(): void {
    this.step.set('preview');
  }

  toggleRow(row: BmwChargingPreviewRow): void {
    if (row.duplicate_of_record_id != null) return;
    this.selected.update(s => {
      const next = new Set(s);
      if (!next.delete(row.row_index)) next.add(row.row_index);
      return next;
    });
  }

  toggleAll(): void {
    const all = this.selectedRows().length === this.selectableCount();
    this.selected.set(
      all ? new Set() : new Set(this.rows().filter(r => r.duplicate_of_record_id == null).map(r => r.row_index)),
    );
  }

  /** Preview -> either straight to commit, or the estimate-or-leave question when values are missing. */
  next(): void {
    if (!this.selectedRows().length) return;
    if (this.selectedMissingRows().length) {
      this.choice.set('estimate');
      this.step.set('estimate');
    } else {
      this.commit();
    }
  }

  /** The user typed the battery capacity: re-run the preview so the backend returns estimates. */
  recalculate(): void {
    const f = this.file();
    const cap = this.capacityControl.value;
    if (!f || cap == null || this.capacityControl.invalid) {
      this.capacityControl.markAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this._api.preview(f, this.car.id, cap).subscribe({
      next: p => {
        this.busy.set(false);
        this.preview.set(p);
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.error.set(this._errorMessage(e));
      },
    });
  }

  commit(): void {
    const useEstimate = this.step() === 'estimate' && this.choice() === 'estimate';
    const rows = this.selectedRows().map(r => this._toCommitRow(r, useEstimate));
    this.busy.set(true);
    this.error.set(null);
    this._api.commit(this.car.id, rows, this.companyExpense()).subscribe({
      next: async res => {
        this.busy.set(false);
        const toast = await this._toastCtrl.create({
          message: this._transloco.translate('maintenance.bmwImport.toast.done', {
            created: res.created,
            skipped: res.skipped_duplicates,
          }),
          duration: 3000,
          color: 'success',
          position: 'top',
        });
        void toast.present();
        this.imported.emit({ created: res.created, skipped: res.skipped_duplicates });
      },
      error: () => {
        this.busy.set(false);
        this.error.set(this._transloco.translate('maintenance.bmwImport.errors.generic'));
      },
    });
  }

  private _toCommitRow(r: BmwChargingPreviewRow, useEstimate: boolean): BmwChargingCommitRow {
    const estimated: BmwMissingField[] = [];
    const missing: BmwMissingField[] = [];
    let energy = r.energy_kwh;
    let cost = r.cost;
    if (r.missing.includes('energy_kwh')) {
      if (useEstimate && r.estimated_energy_kwh != null) {
        energy = r.estimated_energy_kwh;
        estimated.push('energy_kwh');
      } else {
        energy = null;
        missing.push('energy_kwh');
      }
    }
    if (r.missing.includes('cost')) {
      if (useEstimate && r.estimated_cost != null) {
        cost = r.estimated_cost;
        estimated.push('cost');
      } else {
        cost = null;
        missing.push('cost');
      }
    }
    return {
      service_date: r.plugged_at,
      mileage: r.mileage,
      energy_kwh: energy,
      cost,
      currency: r.currency,
      // The MyBMW location label is ignored on purpose; the address goes into the notes.
      description: this._transloco.translate('maintenance.bmwImport.defaultDescription'),
      soc_start: r.soc_start,
      soc_end: r.soc_end,
      notes: this._buildNotes(r),
      estimated_fields: estimated,
      missing_fields: missing,
    };
  }

  private _buildNotes(r: BmwChargingPreviewRow): string | null {
    const t = (k: string, p?: Record<string, unknown>) => this._transloco.translate(`maintenance.bmwImport.notes.${k}`, p);
    const lines: string[] = [];
    if (r.address) lines.push(t('address', { value: r.address }));
    if (r.soc_start != null && r.soc_end != null) lines.push(t('soc', { start: this.pct(r.soc_start), end: this.pct(r.soc_end) }));
    if (r.duration_minutes != null) {
      const h = Math.floor(r.duration_minutes / 60);
      const m = Math.round(r.duration_minutes % 60);
      lines.push(t('duration', { value: h > 0 ? t('hm', { h, m }) : t('m', { m }) }));
    }
    if (r.tariff_per_kwh != null) lines.push(t('tariff', { value: r.tariff_per_kwh, currency: r.currency }));
    if (r.unplugged_at) lines.push(t('unplugged', { value: this._formatDateTime(r.unplugged_at) }));
    return lines.length ? lines.join('\n') : null;
  }

  /** Battery level 0..1 from the file -> whole percent. */
  pct(v: number | null): number {
    return Math.round((v ?? 0) * 100);
  }

  formatDateTime(iso: string): string {
    return this._formatDateTime(iso);
  }

  private _formatDateTime(iso: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString(this._transloco.getActiveLang(), { dateStyle: 'medium', timeStyle: 'short' });
  }

  private _errorMessage(e: HttpErrorResponse): string {
    const code = e.error?.code ?? e.error?.message?.code;
    const known = ['BMW_IMPORT_INVALID_FILE', 'BMW_IMPORT_NO_ROWS', 'BMW_IMPORT_FILE_TOO_LARGE'];
    return this._transloco.translate(
      known.includes(code) ? `maintenance.bmwImport.errors.${code}` : 'maintenance.bmwImport.errors.generic',
    );
  }
}
