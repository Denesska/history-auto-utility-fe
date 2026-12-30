import { ChangeDetectorRef, Directive, Input, OnInit, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  ControlValueAccessor,
  FormControl,
  FormControlDirective,
  FormControlName,
  FormGroupDirective,
  NgControl,
  NgModel
} from '@angular/forms';
import { Subject, distinctUntilChanged, takeUntil } from 'rxjs';

@Directive()
export abstract class AbstractInputControlDirective<T extends FormControl | AbstractControl> implements ControlValueAccessor, OnInit {
  protected readonly _destroyRef = inject(DestroyRef);
  protected constructor(
    public ngControl: NgControl,
    public changeDetectorRef: ChangeDetectorRef
  ) {
    if (this.ngControl != null) {
      // Setting the value accessor directly (instead of using the providers) to avoid running into a circular import.
      this.ngControl.valueAccessor = this;
    }
  }

  control!: T;
  controlInstanceChanged$ = new Subject<T>();

  @Input()
  set formControl(formControl: T) {
    this.control = formControl;
  }

  // These are just to make Angular happy. Not needed since the control is passed to the child input
  writeValue(obj: unknown): void { }

  registerOnChange(fn: (_: unknown) => void): void { }

  registerOnTouched(fn: unknown): void { }

  ngOnInit() {
    if (this.ngControl instanceof FormControlName) {
      const formGroupDirective = this.ngControl.formDirective as FormGroupDirective;
      const controlName = this.ngControl.name;
      if (!!formGroupDirective && !!controlName) {
        this.control = formGroupDirective.form.controls[controlName] as T;
      }
    } else if (this.ngControl instanceof FormControlDirective) {
      this.control = this.ngControl.control as T;
    } else if (this.ngControl instanceof NgModel) {
      this.control = this.ngControl.control as T;
      this.control.valueChanges.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(() => this.ngControl.viewToModelUpdate(this.control?.value));
    } else if (!this.ngControl) {
      this.control = new FormControl() as T;
    }

    this.controlInstanceChanged$.pipe(takeUntilDestroyed(this._destroyRef)).subscribe(control => {
      this.control = control;
      this.patchControlUpdateFunctions(control);
    });

    this.controlInstanceChanged$.next(this.control);
  }

  private patchControlUpdateFunctions(control: T): void {
    control.statusChanges.pipe(takeUntilDestroyed(this._destroyRef), takeUntil(this.controlInstanceChanged$), distinctUntilChanged()).subscribe(() => {
      this.changeDetectorRef.markForCheck();
    });

    const originalMarkAsTouched = control.markAsTouched;
    control.markAsTouched = (...args) => {
      originalMarkAsTouched.call(control, ...args);
      this.changeDetectorRef.markForCheck();
    };

    const originalMarkAsDirty = control.markAsDirty;
    control.markAsDirty = (...args) => {
      originalMarkAsDirty.call(control, ...args);
      this.changeDetectorRef.markForCheck();
    };

    const originalMarkAsUntouched = control.markAsUntouched;
    control.markAsUntouched = (...args) => {
      originalMarkAsUntouched.call(control, ...args);
      this.changeDetectorRef.markForCheck();
    };

    const originalMarkAsPending = control.markAsPending;
    control.markAsPending = (...args) => {
      originalMarkAsPending.call(control, ...args);
      this.changeDetectorRef.markForCheck();
    };

    const originalMarkAsPristine = control.markAsPristine;
    control.markAsPristine = (...args) => {
      originalMarkAsPristine.call(control, ...args);
      this.changeDetectorRef.markForCheck();
    };
  }
}