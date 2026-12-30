import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CreateTripPayload,
  GeoReverseResult,
  SharedTripDto,
  Trip,
  TripAccessDto,
  TripExpense,
  TripExpensePayload,
  TripFinishBody,
  TripHighlight,
  TripMoment,
  TripMomentPayload,
  TripPhoto,
  TripReceiptExtraction,
  TripStoryGenerateBody,
  TripStoryGenerateResult,
  TripStorySaveBody,
  UpdateTripPayload,
  UserTripDto,
} from './trips.model';

/** HTTP client for the Trips (road trip expenses) API. Hand-written — the generated client is stale. */
@Injectable({ providedIn: 'root' })
export class TripsService {
  private readonly _http = inject(HttpClient);
  private readonly _base = `${environment.apiUrl}/trip`;
  private readonly _tripsChanged$ = new Subject<void>();
  /** Emits after a trip was created, edited, finished, reopened, deleted or a share was accepted/declined/left (drives the car hub tile's subtitle). */
  readonly tripsChanged$ = this._tripsChanged$.asObservable();

  /** For writes made elsewhere (the outbox sender). */
  notifyChanged(): void {
    this._tripsChanged$.next();
  }

  /** All trips of a car, each with its `summary` (no `expenses`). */
  getTripsForCar(carId: number): Observable<Trip[]> {
    return this._http.get<Trip[]>(`${this._base}/car/${carId}`);
  }

  /** Every trip the user can open (all cars + accepted shares), each with its `summary`. */
  getAllTrips(): Observable<UserTripDto[]> {
    return this._http.get<UserTripDto[]>(this._base);
  }

  /** One trip with its `expenses` and `summary`. */
  getTrip(tripId: number): Observable<Trip> {
    return this._http.get<Trip>(`${this._base}/${tripId}`);
  }

  createTrip(payload: CreateTripPayload): Observable<Trip> {
    return this._http.post<Trip>(this._base, payload).pipe(tap(() => this._tripsChanged$.next()));
  }

  updateTrip(tripId: number, payload: UpdateTripPayload): Observable<Trip> {
    return this._http.put<Trip>(`${this._base}/${tripId}`, payload).pipe(tap(() => this._tripsChanged$.next()));
  }

  /** Marks the trip finished (unlocks the story). */
  finishTrip(tripId: number, body: TripFinishBody): Observable<Trip> {
    return this._http.post<Trip>(`${this._base}/${tripId}/finish`, body).pipe(tap(() => this._tripsChanged$.next()));
  }

  reopenTrip(tripId: number): Observable<Trip> {
    return this._http.post<Trip>(`${this._base}/${tripId}/reopen`, {}).pipe(tap(() => this._tripsChanged$.next()));
  }

  /** Short facts about a (finished) trip, shown before writing the story. */
  getHighlights(tripId: number): Observable<TripHighlight[]> {
    return this._http.get<TripHighlight[]>(`${this._base}/${tripId}/highlights`);
  }

  deleteTrip(tripId: number): Observable<unknown> {
    return this._http.delete(`${this._base}/${tripId}`).pipe(tap(() => this._tripsChanged$.next()));
  }

  /** Removes the trip from the caller's lists only; a shared participant also leaves it. */
  hideTrip(tripId: number) {
    return this._http.post<{ hidden: boolean; left_share: boolean }>(`${this._base}/${tripId}/hide`, {})
      .pipe(tap(() => this._tripsChanged$.next()));
  }

  unhideTrip(tripId: number) {
    return this._http.delete(`${this._base}/${tripId}/hide`).pipe(tap(() => this._tripsChanged$.next()));
  }

  addExpense(tripId: number, payload: TripExpensePayload): Observable<TripExpense> {
    return this._http.post<TripExpense>(`${this._base}/${tripId}/expense`, payload);
  }

  updateExpense(expenseId: number, payload: Partial<TripExpensePayload>): Observable<TripExpense> {
    return this._http.put<TripExpense>(`${this._base}/expense/${expenseId}`, payload);
  }

  deleteExpense(expenseId: number): Observable<unknown> {
    return this._http.delete(`${this._base}/expense/${expenseId}`);
  }

  addMoment(tripId: number, payload: TripMomentPayload): Observable<TripMoment> {
    return this._http.post<TripMoment>(`${this._base}/${tripId}/moment`, payload);
  }

  /** Partial update; `null` clears an optional field. */
  updateMoment(momentId: number, payload: Partial<TripMomentPayload>): Observable<TripMoment> {
    return this._http.put<TripMoment>(`${this._base}/moment/${momentId}`, payload);
  }

  deleteMoment(momentId: number): Observable<unknown> {
    return this._http.delete(`${this._base}/moment/${momentId}`);
  }

  /** Memory photos of the trip (all `trip_moment`, each with its optional `expense_id`). */
  getTripPhotos(tripId: number): Observable<TripPhoto[]> {
    return this._http.get<TripPhoto[]>(`${this._base}/${tripId}/photos`);
  }

  /** Asks the AI to write the trip story (20-60 s). Nothing is saved; counts against the Jurnal generation quota. */
  generateStory(tripId: number, body: TripStoryGenerateBody): Observable<TripStoryGenerateResult> {
    return this._http.post<TripStoryGenerateResult>(`${this._base}/${tripId}/story/generate`, body);
  }

  /** Saves a (possibly edited) story as a DRAFT Jurnal entry linked to the trip. */
  saveStory(tripId: number, body: TripStorySaveBody): Observable<{ blog_entry_id: number }> {
    return this._http.post<{ blog_entry_id: number }>(`${this._base}/${tripId}/story/save`, body);
  }

  // ─── Sharing (one trip with another user, no roles) ────────────────────────
  /** Trips other users shared with me, including pending invites. */
  getSharedTrips(): Observable<SharedTripDto[]> {
    return this._http.get<SharedTripDto[]>(`${this._base}/shared`);
  }

  /** Creator first, then accepted people and pending invites. */
  getAccess(tripId: number): Observable<TripAccessDto[]> {
    return this._http.get<TripAccessDto[]>(`${this._base}/${tripId}/access`);
  }

  /** Creator / car owner only. Errors: 404 unknown email, 400 `TRIP_SHARE_SELF|ALREADY_INVITED|ALREADY_HAS_ACCESS`. */
  inviteUser(tripId: number, email: string): Observable<TripAccessDto> {
    return this._http.post<TripAccessDto>(`${this._base}/${tripId}/access/invite`, { email });
  }

  acceptShare(tripId: number): Observable<TripAccessDto> {
    return this._http.post<TripAccessDto>(`${this._base}/${tripId}/access/accept`, {}).pipe(tap(() => this._tripsChanged$.next()));
  }

  declineShare(tripId: number): Observable<unknown> {
    return this._http.post(`${this._base}/${tripId}/access/decline`, {}).pipe(tap(() => this._tripsChanged$.next()));
  }

  /** The invited/shared user gives up their own access. */
  leaveTrip(tripId: number): Observable<unknown> {
    return this._http.delete(`${this._base}/${tripId}/access/leave`).pipe(tap(() => this._tripsChanged$.next()));
  }

  /** Creator / car owner removes a person (or cancels a pending invite). */
  removeAccess(tripId: number, userId: number): Observable<unknown> {
    return this._http.delete(`${this._base}/${tripId}/access/${userId}`);
  }

  /** Scans a receipt photo (multipart `file`, `lang`, `currency_hint`) and returns what could be read from it. */
  extractReceipt(file: File, opts?: { lang?: string; currencyHint?: string }): Observable<TripReceiptExtraction> {
    const body = new FormData();
    body.append('file', file);
    if (opts?.lang) body.append('lang', opts.lang);
    if (opts?.currencyHint) body.append('currency_hint', opts.currencyHint);
    return this._http.post<TripReceiptExtraction>(`${this._base}/extract-receipt`, body);
  }

  /** Reverse-geocodes a GPS fix into a place name, country and its currency. */
  reverseGeocode(lat: number, lng: number): Observable<GeoReverseResult> {
    const params = new HttpParams().set('lat', lat).set('lng', lng);
    return this._http.get<GeoReverseResult>(`${environment.apiUrl}/geo/reverse`, { params });
  }
}
