import { inject, Injectable } from '@angular/core';
import { DuplicateExpensePromptService, MergedWith } from '@hau/shared/services/duplicate-expense-prompt.service';
import { SessionContextService } from '@hau/core/session/session-context.service';
import {
  CarDto,
  CreateMaintenanceRecordDto,
  MaintenanceRecordDto,
} from '@hau/autogenapi/models';
import { BootstrapSharedCarEntry } from '@hau/autogenapi/models/bootstrap-response-dto';
import {
  CarAccessService,
  CarService,
  MaintenanceRecordService,
} from '@hau/autogenapi/services';
import { MaintenanceRecordAllApiService } from '@hau/autogenapi/services/maintenance-record-all.service';
import { MaintenanceActions } from '@hau/features/maintenance/state/maintenance.actions';
import { BootstrapActions } from '@hau/shared/state/bootstrap/bootstrap.actions';
import { _HydrateDependentStates } from '@hau/shared/state/bootstrap/bootstrap.state';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { catchError, forkJoin, of, switchMap, take, tap } from 'rxjs';

function mergeAccessibleCars(
  ownedCars: CarDto[],
  sharedCars: CarDto[],
): CarDto[] {
  const ownedIds = new Set(ownedCars.map(c => c.id));
  return [...ownedCars, ...sharedCars.filter(c => !ownedIds.has(c.id))];
}

function sharedEntriesToCars(sharedCars: BootstrapSharedCarEntry[]): CarDto[] {
  return sharedCars.map(e => e.car);
}

export interface MaintenanceStateModel {
  cars: CarDto[];
  records: MaintenanceRecordDto[];
  selectedCarId: number | null;
  loading: boolean;
  submitting: boolean;
  lastSavedId: number | null;
}

const defaults: MaintenanceStateModel = {
  cars: [],
  records: [],
  selectedCarId: null,
  loading: false,
  submitting: false,
  lastSavedId: null,
};

@State<MaintenanceStateModel>({ name: 'maintenance', defaults })
@Injectable()
export class MaintenanceState {
  private readonly _carService = inject(CarService);
  private readonly _carAccessService = inject(CarAccessService);
  private readonly _sessionContext = inject(SessionContextService);
  private readonly _maintenanceService = inject(MaintenanceRecordService);
  private readonly _maintenanceAllService = inject(
    MaintenanceRecordAllApiService,
  );
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _duplicatePrompt = inject(DuplicateExpensePromptService);

  @Selector()
  static cars(s: MaintenanceStateModel): CarDto[] {
    return s.cars;
  }

  @Selector()
  static records(s: MaintenanceStateModel): MaintenanceRecordDto[] {
    return s.records;
  }

  @Selector()
  static selectedCarId(s: MaintenanceStateModel): number | null {
    return s.selectedCarId;
  }

  @Selector()
  static loading(s: MaintenanceStateModel): boolean {
    return s.loading;
  }

  @Selector()
  static submitting(s: MaintenanceStateModel): boolean {
    return s.submitting;
  }

  @Selector()
  static lastSavedId(s: MaintenanceStateModel): number | null {
    return s.lastSavedId;
  }

  @Selector()
  static selectedCar(s: MaintenanceStateModel): CarDto | null {
    return s.cars.find(c => c.id === s.selectedCarId) ?? null;
  }

  @Selector()
  static recordsForSelectedCar(
    s: MaintenanceStateModel,
  ): MaintenanceRecordDto[] {
    if (!s.selectedCarId) return [];
    return s.records.filter(r => r.car_id === s.selectedCarId);
  }

  @Action(MaintenanceActions.HydrateFromBootstrap)
  hydrateFromBootstrap(
    { patchState, getState }: StateContext<MaintenanceStateModel>,
    { cars, sharedCars, maintenance }: MaintenanceActions.HydrateFromBootstrap,
  ) {
    const allCars = mergeAccessibleCars(cars, sharedEntriesToCars(sharedCars));
    this._applyData(
      patchState,
      getState,
      allCars,
      Object.values(maintenance).flat(),
    );
  }

  @Action(_HydrateDependentStates)
  hydrateFromBootstrapEvent(
    { patchState, getState }: StateContext<MaintenanceStateModel>,
    { ownedCars, sharedCars, maintenance }: _HydrateDependentStates,
  ) {
    const allCars = mergeAccessibleCars(
      ownedCars,
      sharedEntriesToCars(sharedCars),
    );
    this._applyData(
      patchState,
      getState,
      allCars,
      Object.values(maintenance).flat(),
    );
  }

  @Action(MaintenanceActions.LoadAll)
  loadAll({ patchState, dispatch }: StateContext<MaintenanceStateModel>) {
    patchState({ loading: true });

    return forkJoin([
      this._carService.carControllerGetAllCars(),
      this._maintenanceAllService
        .getAllMaintenanceRecords()
        .pipe(catchError(() => of([] as MaintenanceRecordDto[]))),
      this._loadAcceptedSharedCars(),
    ]).pipe(
      take(1),
      tap({
        next: ([ownedCars, records, sharedCars]) =>
          dispatch(
            new MaintenanceActions.LoadAllSuccess(
              mergeAccessibleCars(ownedCars, sharedCars),
              records,
            ),
          ),
        error: () => dispatch(new MaintenanceActions.LoadAllError()),
      }),
    );
  }

  @Action(MaintenanceActions.LoadAllSuccess)
  loadAllSuccess(
    { patchState, getState }: StateContext<MaintenanceStateModel>,
    { cars, records }: MaintenanceActions.LoadAllSuccess,
  ) {
    this._applyData(patchState, getState, cars, records);
  }

  @Action(MaintenanceActions.LoadAllError)
  loadAllError({ patchState }: StateContext<MaintenanceStateModel>) {
    patchState({ loading: false });
  }

  @Action(MaintenanceActions.SelectCar)
  selectCar(
    { patchState }: StateContext<MaintenanceStateModel>,
    { carId }: MaintenanceActions.SelectCar,
  ) {
    patchState({ selectedCarId: carId });
  }

  @Action(MaintenanceActions.CreateRecord)
  createRecord(
    { patchState, dispatch }: StateContext<MaintenanceStateModel>,
    { dto }: MaintenanceActions.CreateRecord,
  ) {
    patchState({ submitting: true });
    return this._maintenanceService
      .maintenanceRecordControllerCreateMaintenanceRecord({
        body: dto as CreateMaintenanceRecordDto,
      })
      .pipe(
        take(1),
        tap({
          next: record =>
            dispatch(
              new MaintenanceActions.CreateRecordSuccess(
                record as unknown as MaintenanceRecordDto,
              ),
            ),
          error: err => {
            // A possible-duplicate 409 is not a failure: the panel asks the user and resends.
            if (this._duplicatePrompt.parse(err)) patchState({ submitting: false });
            else dispatch(new MaintenanceActions.CreateRecordError());
          },
        }),
      );
  }

  @Action(MaintenanceActions.CreateRecordSuccess)
  async createRecordSuccess(
    { patchState, getState, dispatch }: StateContext<MaintenanceStateModel>,
    { record }: MaintenanceActions.CreateRecordSuccess,
  ) {
    // lastSavedId must land before the dispatch()'s caller can observe it (e.g. to
    // attach uploads to the new record), so patch state before the toast's awaits.
    // A merged create returns an entry that already exists: replace it instead of adding a second row.
    const merged = (record as { merged_with?: MergedWith }).merged_with;
    const records = merged
      ? [...getState().records.filter(r => r.id !== record.id), record]
      : [...getState().records, record];
    patchState({
      submitting: false,
      records,
      cars: this._bumpCarMileage(getState().cars, record),
      lastSavedId: record.id,
    });
    // Keeps BootstrapState.maintenance (read live by the Plan page's progress
    // bars, and re-hydrated into this same state on next entry — see
    // hydrateFromBootstrap below) from going stale the moment a record is added.
    dispatch(
      new BootstrapActions.PatchCarMaintenance(
        record.car_id,
        records.filter(r => r.car_id === record.car_id),
      ),
    );
    if (merged) {
      await this._duplicatePrompt.showMerged(merged);
      return;
    }
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('maintenance.toast.createSuccess'),
      duration: 2500,
      color: 'success',
      position: 'top',
    });
    await toast.present();
  }

  @Action(MaintenanceActions.CreateRecordError)
  async createRecordError({ patchState }: StateContext<MaintenanceStateModel>) {
    patchState({ submitting: false });
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('maintenance.toast.createError'),
      duration: 3000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }

  @Action(MaintenanceActions.UpdateRecord)
  updateRecord(
    { patchState, dispatch }: StateContext<MaintenanceStateModel>,
    { id, dto }: MaintenanceActions.UpdateRecord,
  ) {
    patchState({ submitting: true });
    return this._maintenanceService
      .maintenanceRecordControllerUpdateMaintenanceRecord({
        id: String(id),
        body: dto,
      })
      .pipe(
        take(1),
        tap({
          next: record =>
            dispatch(
              new MaintenanceActions.UpdateRecordSuccess(
                record as unknown as MaintenanceRecordDto,
              ),
            ),
          error: () => dispatch(new MaintenanceActions.UpdateRecordError()),
        }),
      );
  }

  @Action(MaintenanceActions.UpdateRecordSuccess)
  async updateRecordSuccess(
    { patchState, getState, dispatch }: StateContext<MaintenanceStateModel>,
    { record }: MaintenanceActions.UpdateRecordSuccess,
  ) {
    const records = getState().records.map(r =>
      r.id === record.id ? record : r,
    );
    patchState({
      submitting: false,
      records,
      cars: this._bumpCarMileage(getState().cars, record),
      lastSavedId: record.id,
    });
    dispatch(
      new BootstrapActions.PatchCarMaintenance(
        record.car_id,
        records.filter(r => r.car_id === record.car_id),
      ),
    );
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('maintenance.toast.updateSuccess'),
      duration: 2500,
      color: 'success',
      position: 'top',
    });
    await toast.present();
  }

  @Action(MaintenanceActions.UpdateRecordError)
  async updateRecordError({ patchState }: StateContext<MaintenanceStateModel>) {
    patchState({ submitting: false });
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('maintenance.toast.updateError'),
      duration: 3000,
      color: 'danger',
      position: 'top',
    });
    await toast.present();
  }

  @Action(MaintenanceActions.DeleteRecord)
  deleteRecord(
    { dispatch }: StateContext<MaintenanceStateModel>,
    { id }: MaintenanceActions.DeleteRecord,
  ) {
    return this._maintenanceService
      .maintenanceRecordControllerDeleteMaintenanceRecord({ id: String(id) })
      .pipe(
        take(1),
        tap({
          next: () => dispatch(new MaintenanceActions.DeleteRecordSuccess(id)),
          error: () => {},
        }),
      );
  }

  @Action(MaintenanceActions.DeleteRecordSuccess)
  deleteRecordSuccess(
    { patchState, getState, dispatch }: StateContext<MaintenanceStateModel>,
    { id }: MaintenanceActions.DeleteRecordSuccess,
  ) {
    const carId = getState().records.find(r => r.id === id)?.car_id;
    const records = getState().records.filter(r => r.id !== id);
    patchState({ records });
    if (carId != null) {
      dispatch(
        new BootstrapActions.PatchCarMaintenance(
          carId,
          records.filter(r => r.car_id === carId),
        ),
      );
    }
  }

  @Action(MaintenanceActions.RefreshCarRecords)
  refreshCarRecords(
    { dispatch }: StateContext<MaintenanceStateModel>,
    { carId }: MaintenanceActions.RefreshCarRecords,
  ) {
    return this._maintenanceService
      .maintenanceRecordControllerGetMaintenanceRecordsByCarId({
        carId: String(carId),
      })
      .pipe(
        take(1),
        tap({
          next: records =>
            dispatch(
              new MaintenanceActions.RefreshCarRecordsSuccess(
                carId,
                records,
              ),
            ),
          // Best-effort: the save itself already succeeded and closed the form —
          // a failed refresh just means the list thumbnail/badge stays stale
          // until the next full reload, same as before this existed.
          error: () => {},
        }),
      );
  }

  @Action(MaintenanceActions.RefreshCarRecordsSuccess)
  refreshCarRecordsSuccess(
    { patchState, getState, dispatch }: StateContext<MaintenanceStateModel>,
    { carId, records }: MaintenanceActions.RefreshCarRecordsSuccess,
  ) {
    // Replaces this car's slice of `records` wholesale with the freshly fetched,
    // attachment-meta-enriched copy (attachmentsCount/thumbnailUrl — computed by
    // _withAttachmentMeta() on the backend's list endpoint, never present on the
    // plain create/update response) so the Istoric list row's thumbnail/📎 badge
    // picks up a just-added/removed attachment immediately, not just after a
    // full reload.
    const merged = [
      ...getState().records.filter(r => r.car_id !== carId),
      ...records,
    ];
    patchState({ records: merged });
    dispatch(new BootstrapActions.PatchCarMaintenance(carId, records));
  }

  // Optimistically keeps `cars` in sync with a just-saved record's mileage — the backend
  // applies the same one-directional rule (never lowers Car.actual_mileage) on save, this
  // just avoids the UI looking stale until the next full reload/bootstrap.
  private _bumpCarMileage(
    cars: CarDto[],
    record: MaintenanceRecordDto,
  ): CarDto[] {
    if (record.mileage == null) return cars;
    return cars.map(c =>
      c.id === record.car_id &&
      (c.actual_mileage == null || record.mileage! > c.actual_mileage)
        ? { ...c, actual_mileage: record.mileage }
        : c,
    );
  }

  private _loadAcceptedSharedCars() {
    // Shared cars are personal-only (backend 403 WRONG_CONTEXT otherwise).
    if (!this._sessionContext.isPersonal()) return of([] as CarDto[]);
    return this._carAccessService.getSharedCars().pipe(
      switchMap(sharedCars => {
        const accepted = sharedCars.filter(c => c.accepted_at !== null);
        if (!accepted.length) return of([] as CarDto[]);
        return forkJoin(
          accepted.map(s =>
            this._carService.carControllerGetCar({ id: String(s.id) }),
          ),
        );
      }),
    );
  }

  private _applyData(
    patchState: StateContext<MaintenanceStateModel>['patchState'],
    getState: StateContext<MaintenanceStateModel>['getState'],
    cars: CarDto[],
    records: MaintenanceRecordDto[],
  ): void {
    const activeCars = cars.filter(c => !c.status || c.status === 'ACTIVE');
    const currentSelectedId = getState().selectedCarId;
    const selectedCarId = currentSelectedId
      ? activeCars.find(c => c.id === currentSelectedId)
        ? currentSelectedId
        : (activeCars[0]?.id ?? null)
      : (activeCars[0]?.id ?? null);
    patchState({ cars: activeCars, records, selectedCarId, loading: false });
  }
}
