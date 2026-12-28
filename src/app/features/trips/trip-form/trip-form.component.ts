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
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkOutline, closeOutline } from 'ionicons/icons';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { take } from 'rxjs';
import { CarDto } from '@hau/autogenapi/models';
import { CarDetailsFacade } from '@hau/features/cars';
import { DefaultCurrencyService } from '@hau/core/currency/default-currency.service';
import { COMMON_CURRENCIES } from '@hau/shared/config/currency.config';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { FormFieldComponent, InputType } from '@hau/shared/component/form-field/form-field.component';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { CreateTripPayload, Trip } from '../trips.model';
import { TripsService } from '../trips.service';
import { invalidFieldsFromError, isoDay, toNumberOrNull, todayIsoDay } from '../trips.util';

/** Currencies offered for a trip's report currency: the app's common ones first, then typical road-trip destinations. */
const TRIP_CURRENCIES: readonly string[] = Array.from(
  new Set([...COMMON_CURRENCIES, 'HUF', 'PLN', 'CZK', 'GBP', 'CHF', 'TRY', 'RSD']),
);

/** Control validator: this date must not be before the `startKey` sibling date. */
function notBefore(startKey: string, errorKey: string) {
  return (control: AbstractControl): ValidationErrors | null => {
    const start = control.parent?.get(startKey)?.value;
    const value = control.value;
    if (value === null || value === '' || value === undefined) return null;
    if (start === null || start === '' || start === undefined) return null;
    // Number inputs hand over strings ("900" < "1000" is false as text) — compare numerically when both are numbers.
    const [a, b] = [toNumberOrNull(value), toNumberOrNull(start)];
    if (a !== null && b !== null && /^[\d.,\s]+$/.test(String(value))) return a < b ? { [errorKey]: true } : null;
    return value < start ? { [errorKey]: true } : null;
  };
}

/**
 * Create / edit a trip in a full-screen panel (same mechanism as `AddMaintenancePanelComponent`).
 *
 * Usage: render it with `@if (open) { <app-trip-form [carId]="id" [trip]="editing" (closed)="..." (saved)="..."> }`.
 * `trip = null` creates, an existing trip edits it. It saves through `TripsService` itself and
 * emits the server's saved trip via `saved`; `closed` fires on cancel / Back.
 */
@Component({
  selector: 'app-trip-form',
  templateUrl: 'trip-form.component.html',
  styleUrls: ['./trip-form.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ReactiveFormsModule,
    IonIcon,
    IonSpinner,
    TranslocoPipe,
    FullscreenPanelComponent,
    FormFieldComponent,
    DropdownComponent,
  ],
})
export class TripFormComponent implements OnInit, OnDestroy {
  private readonly _destroyRef = inject(DestroyRef);
  private readonly _elRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly _renderer = inject(Renderer2);
  private readonly _tripsService = inject(TripsService);
  private readonly _defaultCurrency = inject(DefaultCurrencyService);
  private readonly _carDetails = inject(CarDetailsFacade);
  private readonly _transloco = inject(TranslocoService);

  protected readonly InputType = InputType;

  /** Car the trip belongs to (required when creating). */
  @Input({ required: true }) carId!: number;
  /** New trip from the all-cars page with several cars: offers a car picker, preselecting `carId`. */
  @Input() cars: CarDto[] = [];
  /** Existing trip to edit; `null` creates a new one. */
  @Input() trip: Trip | null = null;

  /** Cancel / device Back. */
  @Output() readonly closed = new EventEmitter<void>();
  /** Emitted with the saved trip (as returned by the API) after a successful create/update. */
  @Output() readonly saved = new EventEmitter<Trip>();

  readonly submitting = signal(false);
  readonly saveFailed = signal(false);
  /** Message of the transient error banner shown after a failed save. */
  readonly errorToast = signal<string | null>(null);
  private _toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly currencyOptions: DropdownOption[] = TRIP_CURRENCIES.map(c => ({ value: c, label: c }));

  carOptions: DropdownOption[] = [];

  readonly form = new FormGroup({
    car_id: new FormControl<number | null>(null),
    name: new FormControl<string>('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    destination: new FormControl<string>('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    start_date: new FormControl<string>(todayIsoDay(), { nonNullable: true, validators: [Validators.required] }),
    end_date: new FormControl<string | null>(null, [notBefore('start_date', 'endBeforeStart')]),
    currency: new FormControl<string>(this._defaultCurrency.defaultCurrency, { nonNullable: true, validators: [Validators.required] }),
    budget: new FormControl<number | null>(null, [Validators.min(0)]),
    start_mileage: new FormControl<number | null>(null, [Validators.min(0)]),
    end_mileage: new FormControl<number | null>(null, [Validators.min(0), notBefore('start_mileage', 'endBeforeStart')]),
    notes: new FormControl<string>('', { nonNullable: true }),
  });

  readonly endDateErrors = { endBeforeStart: 'trips.form.errors.endDateBeforeStart' };
  readonly endMileageErrors = { endBeforeStart: 'trips.form.errors.endKmBeforeStart' };

  constructor() {
    addIcons({ closeOutline, checkmarkOutline });
  }

  get isEdit(): boolean {
    return this.trip !== null;
  }

  ngOnInit(): void {
    // Full-screen panel must out-rank the shell header, which sits outside the routed page's
    // stacking context — move the host to <body> (same technique as AddMaintenancePanelComponent).
    this._renderer.appendChild(document.body, this._elRef.nativeElement);

    const t = this.trip;
    if (t) {
      const currency = t.currency;
      if (!this.currencyOptions.some(o => o.value === currency)) {
        this.currencyOptions.push({ value: currency, label: currency });
      }
      this.form.patchValue({
        name: t.name,
        destination: t.destination ?? '',
        start_date: isoDay(t.start_date),
        end_date: t.end_date ? isoDay(t.end_date) : null,
        currency,
        budget: t.budget,
        start_mileage: t.start_mileage,
        end_mileage: t.end_mileage,
        notes: t.notes ?? '',
      });
    } else if (this.cars.length) {
      this.carOptions = this.cars.map(c => ({ value: c.id, label: c.nickname || `${c.make} ${c.model}` }));
      this.form.controls.car_id.addValidators(Validators.required);
      this.form.controls.car_id.valueChanges
        .pipe(takeUntilDestroyed(this._destroyRef))
        .subscribe(id => this._prefillMileage(this.cars.find(c => c.id === Number(id))));
      this.form.controls.car_id.setValue(this.carId || null);
    } else {
      // Prefill the start odometer with the car's current mileage when it's already loaded.
      this._carDetails.currentCar$.pipe(take(1)).subscribe(car => {
        if (car && car.id === this.carId && car.current_mileage != null) {
          this.form.controls.start_mileage.setValue(car.current_mileage);
        }
      });
    }

    // Cross-field validators depend on a sibling — re-run them when it changes.
    this.form.controls.start_date.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.form.controls.end_date.updateValueAndValidity());
    this.form.controls.start_mileage.valueChanges
      .pipe(takeUntilDestroyed(this._destroyRef))
      .subscribe(() => this.form.controls.end_mileage.updateValueAndValidity());
  }

  /** The chosen car's odometer, unless the user already typed one. */
  private _prefillMileage(car: CarDto | undefined): void {
    const ctrl = this.form.controls.start_mileage;
    if (ctrl.pristine) ctrl.setValue(car?.current_mileage ?? null);
  }

  ngOnDestroy(): void {
    clearTimeout(this._toastTimer);
    // We reparented ourselves to <body> — Angular's own cleanup doesn't know about that.
    const el = this._elRef.nativeElement;
    if (el.parentNode === document.body) this._renderer.removeChild(document.body, el);
  }

  close(): void {
    this.closed.emit();
  }

  save(): void {
    if (this.submitting()) return;
    for (const ctrl of Object.values(this.form.controls)) {
      if (ctrl.hasError('server')) ctrl.updateValueAndValidity({ emitEvent: false });
    }
    if (!revealInvalidFields(this.form, this._elRef)) return;

    const v = this.form.getRawValue();
    const payload: CreateTripPayload = {
      car_id: this.cars.length ? Number(v.car_id) : this.carId,
      name: v.name.trim(),
      destination: v.destination.trim() || null,
      start_date: `${v.start_date}T00:00:00.000Z`,
      end_date: v.end_date ? `${v.end_date}T00:00:00.000Z` : null,
      currency: v.currency,
      budget: toNumberOrNull(v.budget),
      start_mileage: toNumberOrNull(v.start_mileage),
      end_mileage: toNumberOrNull(v.end_mileage),
      notes: v.notes.trim() || null,
    };

    this.submitting.set(true);
    this.saveFailed.set(false);
    const request$ = this.trip
      ? this._tripsService.updateTrip(this.trip.id, (({ car_id: _c, ...rest }) => rest)(payload))
      : this._tripsService.createTrip(payload);
    request$.subscribe({
      next: saved => {
        this.submitting.set(false);
        this.saved.emit(saved);
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.saveFailed.set(true);
        const fields = invalidFieldsFromError(err);
        for (const name of fields) {
          const ctrl = (this.form.controls as Record<string, AbstractControl>)[name];
          ctrl?.setErrors({ server: true });
          ctrl?.markAsTouched();
        }
        this._toast(fields.length ? 'trips.form.saveInvalid' : 'trips.form.saveError');
        if (fields.length) setTimeout(() => this._scrollToError());
      },
    });
  }

  private _scrollToError(): void {
    const first = this._elRef.nativeElement.querySelector<HTMLElement>('.hau-field--error');
    first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /** In-panel toast (an Ionic toast would sit under this full-screen panel). */
  private _toast(key: string): void {
    this.errorToast.set(this._transloco.translate(key));
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.errorToast.set(null), 4500);
  }
}
