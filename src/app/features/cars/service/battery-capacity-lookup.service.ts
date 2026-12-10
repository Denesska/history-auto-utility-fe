import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface BatteryLookupRequest {
  make: string;
  model: string;
  year?: number;
  variant?: string;
}

export interface BatteryLookupOption {
  label: string;
  usable_kwh: number;
  gross_kwh: number | null;
  years: string | null;
}

export interface BatteryLookupResult {
  options: BatteryLookupOption[];
  confident: boolean;
  sources: string[];
}

/** Hand-written client for the online battery-capacity lookup (auth via the HTTP interceptor). Only suggests — the user confirms. */
@Injectable({ providedIn: 'root' })
export class BatteryCapacityLookupService {
  private readonly _http = inject(HttpClient);

  lookup(body: BatteryLookupRequest): Observable<BatteryLookupResult> {
    return this._http.post<BatteryLookupResult>(`${environment.apiUrl}/car/battery-capacity/lookup`, body);
  }
}
