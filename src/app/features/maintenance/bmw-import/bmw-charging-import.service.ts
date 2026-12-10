import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type BmwMissingField = 'energy_kwh' | 'cost';

export interface BmwChargingPreviewRow {
  row_index: number;
  plugged_at: string;
  unplugged_at: string | null;
  mileage: number | null;
  soc_start: number | null;
  soc_end: number | null;
  location_name: string | null;
  address: string | null;
  energy_kwh: number | null;
  cost: number | null;
  currency: string;
  tariff_per_kwh: number | null;
  duration_minutes: number | null;
  /** Energy that reached the battery, and the loss vs. the wall energy (null when not computable). */
  battery_energy_kwh: number | null;
  charging_loss_kwh: number | null;
  charging_loss_pct: number | null;
  estimated_energy_kwh: number | null;
  estimated_cost: number | null;
  missing: BmwMissingField[];
  duplicate_of_record_id: number | null;
}

export interface BmwChargingPreview {
  file_vin_suffix: string | null;
  car_vin_suffix: string | null;
  vin_mismatch: boolean;
  file_car_label: string | null;
  period_label: string | null;
  /** kWh from the wall per 100% battery (estimation basis). */
  battery_capacity_kwh: number | null;
  /** Usable battery capacity set on the car; needed for the losses. */
  car_battery_capacity_kwh: number | null;
  rows: BmwChargingPreviewRow[];
  skipped_rows: number;
  /** Sessions dropped by the backend because nothing was charged (0 kWh / 0 min). */
  ignored_no_energy: number;
}

export interface BmwChargingCommitRow {
  service_date: string;
  mileage: number | null;
  energy_kwh: number | null;
  cost: number | null;
  currency: string;
  description: string;
  notes: string | null;
  soc_start?: number | null;
  soc_end?: number | null;
  estimated_fields: BmwMissingField[];
  missing_fields: BmwMissingField[];
}

export interface BmwChargingCommitResult {
  created: number;
  skipped_duplicates: number;
}

/** A car the shared file can be imported into (already filtered to the current account context by the backend). */
export interface BmwIdentifyCar {
  id: number;
  label: string;
  vin_suffix: string | null;
  fuel_type: string | null;
  matches_vin: boolean;
}

export interface BmwChargingIdentify {
  file_vin_suffix: string | null;
  file_car_label: string | null;
  period_label: string | null;
  row_count: number;
  cars: BmwIdentifyCar[];
}

/** Backend error codes of the preview endpoint (400 body `code`). */
export type BmwImportErrorCode =
  | 'BMW_IMPORT_INVALID_FILE'
  | 'BMW_IMPORT_NO_ROWS'
  | 'BMW_IMPORT_FILE_TOO_LARGE';

/** Hand-written client for the MyBMW charging-session import endpoints (auth via the HTTP interceptor). */
@Injectable({ providedIn: 'root' })
export class BmwChargingImportService {
  private readonly _http = inject(HttpClient);
  private readonly _base = `${environment.apiUrl}/maintenance-record/import/bmw-charging`;

  /** Reads just enough of the file to suggest which car it belongs to (no car chosen yet). */
  identify(file: File): Observable<BmwChargingIdentify> {
    const form = new FormData();
    form.append('file', file, file.name);
    return this._http.post<BmwChargingIdentify>(`${this._base}/identify`, form);
  }

  preview(file: File, carId: number, batteryCapacityKwh?: number | null): Observable<BmwChargingPreview> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('car_id', String(carId));
    if (batteryCapacityKwh != null) form.append('battery_capacity_kwh', String(batteryCapacityKwh));
    return this._http.post<BmwChargingPreview>(`${this._base}/preview`, form);
  }

  commit(carId: number, rows: BmwChargingCommitRow[], isCompanyExpense = false): Observable<BmwChargingCommitResult> {
    return this._http.post<BmwChargingCommitResult>(`${this._base}/commit`, {
      car_id: carId,
      rows,
      is_company_expense: isCompanyExpense,
    });
  }
}
