import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, signal, TemplateRef, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { SharedFileService } from '@hau/core/share/shared-file.service';
import { CARS_ROUTES } from '@hau/features/cars';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { FormFieldComponent } from '@hau/shared/component/form-field/form-field.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { IonContent, IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { carOutline, closeOutline } from 'ionicons/icons';
import { finalize, Subscription, take } from 'rxjs';
import { MAINTENANCE_ROUTES } from '../maintenance.routes.const';
import { MaintenanceFacade } from '../state/maintenance.facade';
import { BmwChargingIdentify, BmwChargingImportService } from './bmw-charging-import.service';
import { BmwChargingImportPanelComponent } from './bmw-charging-import-panel.component';

type View = 'loading' | 'choose' | 'empty' | 'error';

/**
 * Landing screen for a MyBMW charging export shared into the app (OS share sheet, see
 * core/share/shared-file.service.ts): asks the backend which car the file fits, lets the user
 * confirm/choose it, then opens the regular import panel with the file preloaded.
 */
@Component({
  selector: 'app-bmw-share-import',
  templateUrl: './bmw-share-import.component.html',
  styleUrls: ['./bmw-share-import.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    TranslocoPipe,
    IonIcon,
    IonSpinner,
    IonContent,
    FormFieldComponent,
    DropdownComponent,
    BmwChargingImportPanelComponent,
  ],
})
export class BmwShareImportComponent {
  private readonly _shared = inject(SharedFileService);
  private readonly _api = inject(BmwChargingImportService);
  private readonly _router = inject(Router);
  private readonly _facade = inject(MaintenanceFacade);
  private readonly _el = inject(ElementRef<HTMLElement>);
  private readonly _transloco = inject(TranslocoService);
  private readonly _headerActions = inject(HeaderActionsService);

  private readonly _headerStartActionsTpl = viewChild.required<TemplateRef<unknown>>('headerStartActionsTpl');
  private _titleSub?: Subscription;

  readonly view = signal<View>('loading');
  readonly error = signal<string | null>(null);
  readonly file = signal<File | null>(null);
  readonly info = signal<BmwChargingIdentify | null>(null);
  /** Set by "Continue": opens the import panel for this car with the file preloaded. */
  readonly importCar = signal<{ id: number; make: string; model: string } | null>(null);
  readonly carControl = new FormControl<number | null>(null, [Validators.required]);

  readonly carOptions = computed<DropdownOption[]>(() =>
    (this.info()?.cars ?? []).map(c => ({
      value: c.id,
      label: c.vin_suffix
        ? `${c.label} · ${this._transloco.translate('maintenance.bmwImport.share.vinHint', { suffix: c.vin_suffix })}`
        : c.label,
    })),
  );

  constructor() {
    addIcons({ closeOutline, carOutline });
    // Picks the file up whether it was there before this screen opened or arrives while it is open.
    effect(() => {
      const f = this._shared.pending();
      if (!f) return;
      this._shared.clear();
      this._start(f);
    });
    effect(() => {
      const key = this._shared.pendingError();
      if (!key) return;
      this._shared.clearError();
      this.file.set(null);
      this.importCar.set(null);
      this.error.set(this._transloco.translate(key));
      this.view.set('error');
    });
  }

  ionViewWillEnter(): void {
    this._headerActions.setStart(this._headerStartActionsTpl());
    // A shared file can cold-start the app here, before the translations have loaded.
    this._titleSub?.unsubscribe();
    this._titleSub = this._transloco
      .selectTranslate<string>('maintenance.bmwImport.title')
      .subscribe(title => this._headerActions.setTitle(title));
  }

  ionViewWillLeave(): void {
    this._titleSub?.unsubscribe();
    this._headerActions.clear();
    this._headerActions.clearTitle();
  }

  private _start(f: File): void {
    this.file.set(f);
    this.importCar.set(null);
    this.error.set(null);
    this.info.set(null);
    this.carControl.reset(null);
    this.view.set('loading');
    this._api.identify(f).subscribe({
      next: res => {
        this.info.set(res);
        if (!res.cars.length) {
          this.view.set('empty');
          return;
        }
        const matching = res.cars.filter(c => c.matches_vin);
        const preselected = matching.length === 1 ? matching[0] : res.cars.length === 1 ? res.cars[0] : null;
        this.carControl.setValue(preselected?.id ?? null);
        this.view.set('choose');
      },
      error: (e: HttpErrorResponse) => {
        this.error.set(this._errorMessage(e));
        this.view.set('error');
      },
    });
  }

  /** The "12 charging sessions, <period>, <car>" line. */
  get summary(): string {
    const i = this.info();
    if (!i) return '';
    const parts = [this._transloco.translate('maintenance.bmwImport.share.sessions', { count: i.row_count })];
    if (i.period_label) parts.push(i.period_label);
    if (i.file_car_label) parts.push(i.file_car_label);
    return parts.join(', ');
  }

  get showCarPicker(): boolean {
    return (this.info()?.cars.length ?? 0) > 1;
  }

  get selectedCarLabel(): string {
    const id = this.carControl.value;
    return this.info()?.cars.find(c => c.id === id)?.label ?? '';
  }

  next(): void {
    if (!revealInvalidFields(this.carControl, this._el)) return;
    const car = this.info()?.cars.find(c => c.id === this.carControl.value);
    if (!car) return;
    // The panel only needs id (+ make/model for its pick-step intro, which a preloaded file skips).
    this.importCar.set({ id: car.id, make: car.label, model: '' });
  }

  onImported(): void {
    const id = this.importCar()?.id;
    if (id == null) {
      this._leaveAfterImport();
      return;
    }
    // History reads the records already loaded in the app, so fetch the new ones before opening it.
    this._facade
      .refreshCarRecords(id)
      .pipe(
        take(1),
        finalize(() => this._leaveAfterImport(id)),
      )
      .subscribe({ error: () => undefined });
  }

  private _leaveAfterImport(id?: number): void {
    this.importCar.set(null);
    void this._router.navigateByUrl(
      id != null ? `${CARS_ROUTES.details.fullPath}/${id}/istoric` : MAINTENANCE_ROUTES.root.fullPath,
      { replaceUrl: true },
    );
  }

  /** Close the whole flow (or just the panel back to the car choice). */
  close(): void {
    void this._router.navigateByUrl(MAINTENANCE_ROUTES.root.fullPath, { replaceUrl: true });
  }

  private _errorMessage(e: HttpErrorResponse): string {
    const code = e.error?.code ?? e.error?.message?.code;
    const known = ['BMW_IMPORT_INVALID_FILE', 'BMW_IMPORT_NO_ROWS', 'BMW_IMPORT_FILE_TOO_LARGE'];
    return this._transloco.translate(
      known.includes(code) ? `maintenance.bmwImport.errors.${code}` : 'maintenance.bmwImport.errors.generic',
    );
  }
}
