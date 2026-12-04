import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BlogSeries, JournalAssistRequest, JournalAssistResult, JournalQuota } from '../models/journal-ai.model';

/** Series and AI assistant endpoints of `/api/blog` (hand-written: api-backend.yaml is stale). */
@Injectable({ providedIn: 'root' })
export class JournalApiService {
  private readonly _http = inject(HttpClient);
  private readonly _base = `${environment.apiUrl}/blog`;

  getSeries(carId?: number): Observable<BlogSeries[]> {
    const params = carId != null ? new HttpParams().set('car_id', carId) : undefined;
    return this._http.get<BlogSeries[]>(`${this._base}/series`, { params });
  }

  createSeries(carId: number, title: string): Observable<BlogSeries> {
    return this._http.post<BlogSeries>(`${this._base}/series`, { car_id: carId, title });
  }

  getQuota(): Observable<JournalQuota> {
    return this._http.get<JournalQuota>(`${this._base}/ai/quota`);
  }

  /** Returns a proposal; nothing is saved. */
  assist(request: JournalAssistRequest): Observable<JournalAssistResult> {
    return this._http.post<JournalAssistResult>(`${this._base}/ai/assist`, request);
  }
}
