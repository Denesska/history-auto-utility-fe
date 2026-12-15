import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { catchError, map, Observable, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { GeoBias, GeoReverseResponse, GeoSearchResult } from './geo.model';

/** Place search (type-ahead) and reverse geocoding, both proxied by our backend (`/api/geo/*`, OSM data). */
@Injectable({ providedIn: 'root' })
export class GeoApiService {
  private readonly _http = inject(HttpClient);
  private readonly _transloco = inject(TranslocoService);

  /** Never errors: a failed lookup is just "no results". */
  search(q: string, bias?: GeoBias | null): Observable<GeoSearchResult[]> {
    let params = new HttpParams().set('q', q).set('lang', this._transloco.getActiveLang());
    if (bias) params = params.set('lat', bias.lat).set('lng', bias.lng);
    return this._http.get<{ results: GeoSearchResult[] }>(`${environment.apiUrl}/geo/search`, { params }).pipe(
      map(r => r?.results ?? []),
      catchError(() => of([] as GeoSearchResult[])),
    );
  }

  /** Terrain-model (DEM) elevation estimate, metres above sea level; `null` when unknown. No server throttle — callers throttle. */
  elevation(lat: number, lng: number): Observable<{ elevation_m: number | null; source: 'dem' }> {
    const params = new HttpParams().set('lat', lat).set('lng', lng);
    return this._http.get<{ elevation_m: number | null; source: 'dem' }>(`${environment.apiUrl}/geo/elevation`, { params });
  }

  /** `precise` = the exact pin (POI / street level) instead of the city the point is in. */
  reverse(lat: number, lng: number, precise = false): Observable<GeoReverseResponse> {
    let params = new HttpParams().set('lat', lat).set('lng', lng);
    if (precise) params = params.set('precise', 'true');
    return this._http.get<GeoReverseResponse>(`${environment.apiUrl}/geo/reverse`, { params });
  }
}
