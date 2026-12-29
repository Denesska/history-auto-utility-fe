import { intlLocale } from '@hau/shared/utils/locale.util';
import { PlaceValue } from '@hau/core/geo/geo.model';
import { Trip, TripExpense } from './trips.model';

/** 'YYYY-MM-DD' part of an ISO date(-time) string. Dates are stored as calendar days, so no time-zone math. */
export function isoDay(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}

export function todayIsoDay(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** `15 Aug 2026`-style, in the active UI language. */
export function formatTripDay(iso: string | null | undefined): string {
  const day = isoDay(iso);
  if (!day) return '—';
  return dayToDate(day).toLocaleDateString(intlLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/** "15 Aug 2026 – 22 Aug 2026", or just the start when the trip has no end date. */
export function formatTripDateRange(trip: Pick<Trip, 'start_date' | 'end_date'>): string {
  const start = formatTripDay(trip.start_date);
  return trip.end_date ? `${start} – ${formatTripDay(trip.end_date)}` : start;
}

/**
 * True when today falls within start..end (or end is null and the trip already started). An unfinished trip
 * (`finished_at` null) stays ongoing past its end date: the end date is only a plan until the user finishes it.
 */
export function isTripOngoing(trip: Pick<Trip, 'start_date' | 'end_date'> & { finished_at?: string | null }): boolean {
  const today = todayIsoDay();
  const start = isoDay(trip.start_date);
  const end = isoDay(trip.end_date);
  if (trip.finished_at === null) return start <= today;
  return start <= today && (!end || today <= end);
}

/** Current local time as 'HH:mm'. */
export function nowTimeString(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Local calendar day ('YYYY-MM-DD') of a full ISO datetime such as `spent_at`. */
export function localDayOf(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ISO datetime to send for a date + optional 'HH:mm': no time = that local day at 12:00 (and the time flag false). */
export function toIsoWithOptionalTime(date: string, time: string | null | undefined): { iso: string; timeKnown: boolean } {
  const t = (time ?? '').trim();
  return { iso: new Date(`${date}T${t || '12:00'}`).toISOString(), timeKnown: !!t };
}

/** Localised 'HH:mm' of an ISO datetime, or '' when the time is unknown. */
export function formatTripTime(iso: string, timeKnown: boolean | null | undefined): string {
  return timeKnown === false
    ? ''
    : new Date(iso).toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' });
}

/** Sort key inside a day (newest first when sorted descending): timed items first, untimed after. */
export function compareWithinDay(a: { at: number; timeKnown: boolean }, b: { at: number; timeKnown: boolean }): number {
  if (a.timeKnown !== b.timeKnown) return a.timeKnown ? -1 : 1;
  return b.at - a.at;
}

/**
 * Day to offer as a "same day as last expense" shortcut when the user is adding an expense after the fact:
 * only for finished trips or when today is outside start..end. The last expense's day wins, else the trip's
 * last day. `null` when the trip is ongoing or the day would just be today.
 */
export function catchUpDay(
  trip: Pick<Trip, 'start_date' | 'end_date' | 'finished_at' | 'expenses'>,
): { day: string; fromExpense: boolean } | null {
  if (!trip.finished_at && isTripOngoing(trip)) return null;
  const last = (trip.expenses ?? []).reduce<string | null>((a, e) => (!a || e.spent_at > a ? e.spent_at : a), null);
  const candidate = last
    ? { day: localDayOf(last), fromExpense: true }
    : { day: isoDay(trip.end_date) || isoDay(trip.start_date), fromExpense: false };
  return candidate.day && candidate.day !== todayIsoDay() ? candidate : null;
}

/** "1 250 RON" — whole units, grouped for the active locale. */
export function formatMoney(amount: number | null | undefined, currency: string): string {
  const n = Number(amount ?? 0);
  return `${n.toLocaleString(intlLocale(), { maximumFractionDigits: 0 })} ${currency}`;
}

/** Whole-number share of the budget spent, or null when the trip has no budget. */
export function budgetPercent(trip: Pick<Trip, 'budget' | 'summary'>): number | null {
  if (!trip.budget || trip.budget <= 0) return null;
  return Math.round(((trip.summary?.total ?? 0) / trip.budget) * 100);
}

/**
 * Number from a form value, or null when empty. `<app-form-field type="number">` delivers the typed text
 * as a STRING (its input's `type` is bound dynamically, so Angular's number accessor never attaches),
 * and the API rejects "42" for numeric fields — always run numeric controls through this before sending.
 */
export function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * The car's odometer now. `current_mileage` is the reading from when the car was added / bought (despite its name);
 * `actual_mileage` is the live one, so it wins.
 */
export function carOdometer(car: { actual_mileage?: number | null; current_mileage?: number | null } | null | undefined): number | null {
  return car?.actual_mileage ?? car?.current_mileage ?? null;
}

/**
 * End odometer to offer when finishing a trip: the trip's latest refuel that has one, or the car's odometer when
 * that is higher. Null when nothing is known or the result would be below the trip's start odometer.
 */
export function suggestEndMileage(
  trip: { start_mileage: number | null; expenses?: Pick<TripExpense, 'spent_at' | 'mileage'>[] },
  odometer: number | null,
): number | null {
  let last: { at: string; km: number } | null = null;
  for (const e of trip.expenses ?? []) {
    if (e.mileage != null && (!last || e.spent_at > last.at)) last = { at: e.spent_at, km: e.mileage };
  }
  const km = Math.max(last?.km ?? 0, odometer ?? 0);
  return km > 0 && km >= (trip.start_mileage ?? 0) ? km : null;
}

/** Field names the API's class-validator 400 (`message: ['fuel_liters must be ...', ...]`) complains about. */
export function invalidFieldsFromError(err: unknown): string[] {
  const message = (err as { error?: { message?: unknown } } | null)?.error?.message;
  if (!Array.isArray(message)) return [];
  return message
    .map(m => /^(\w+)\s/.exec(String(m))?.[1])
    .filter((f): f is string => !!f);
}

export interface PhotoMeta {
  /** Local `YYYY-MM-DD` / `HH:mm` of the capture time, or `''` when the photo has none. */
  date: string;
  time: string;
  lat: number | null;
  lng: number | null;
}

/**
 * Capture time and GPS read from a photo's EXIF (call it with the original file, before any resize strips it).
 * Lazy-loads `exifr`; returns null when there is nothing useful or the file can't be parsed.
 */
export async function readPhotoMeta(file: File): Promise<PhotoMeta | null> {
  try {
    const { parse } = await import('exifr');
    const exif = await parse(file, { gps: true });
    if (!exif) return null;
    const raw: unknown = exif.DateTimeOriginal ?? exif.CreateDate;
    const d = raw instanceof Date && !isNaN(raw.getTime()) ? raw : null;
    const hasGps = Number.isFinite(exif.latitude) && Number.isFinite(exif.longitude);
    if (!d && !hasGps) return null;
    const p = (n: number): string => String(n).padStart(2, '0');
    return {
      date: d ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : '',
      time: d ? `${p(d.getHours())}:${p(d.getMinutes())}` : '',
      lat: hasGps ? exif.latitude : null,
      lng: hasGps ? exif.longitude : null,
    };
  } catch {
    return null;
  }
}

/**
 * Newest expense or memory of the trip with a place name (one with coordinates wins over a name-only one),
 * as a place-field value for the "Last place" chip. Name-only places are `manual`, located ones `search`.
 */
export function lastTripPlace(trip: Trip): PlaceValue | null {
  let best: { at: string; located: boolean; place: PlaceValue } | null = null;
  const consider = (at: string, name: string | null, lat: number | null, lng: number | null, cc: string | null): void => {
    const n = (name ?? '').trim();
    if (!n) return;
    const located = lat != null && lng != null;
    if (best && (best.located !== located ? best.located : best.at >= at)) return;
    best = {
      at,
      located,
      place: { name: n, label: null, lat: located ? lat : null, lng: located ? lng : null, country_code: cc, currency: null, source: located ? 'search' : 'manual' },
    };
  };
  for (const e of trip.expenses ?? []) consider(e.spent_at, e.location_name, e.latitude, e.longitude, e.country_code);
  for (const m of trip.moments ?? []) consider(m.happened_at, m.location_name, m.latitude, m.longitude, m.country_code);
  return (best as { place: PlaceValue } | null)?.place ?? null;
}

/** Where the user last recorded something in this trip (newest expense or memory with coordinates): bias for place search / map. */
export function lastTripLocation(trip: Trip): { lat: number; lng: number } | null {
  let best: { at: string; lat: number; lng: number } | null = null;
  const consider = (at: string, lat: number | null, lng: number | null): void => {
    if (lat == null || lng == null) return;
    if (!best || at > best.at) best = { at, lat, lng };
  };
  for (const e of trip.expenses ?? []) consider(e.spent_at, e.latitude, e.longitude);
  for (const m of trip.moments ?? []) consider(m.happened_at, m.latitude, m.longitude);
  const b = best as { lat: number; lng: number } | null;
  return b ? { lat: b.lat, lng: b.lng } : null;
}

/** "1 234 m" (locale grouping) — altitude of a Live snapshot. */
export function formatAltitude(metres: number): string {
  return `${Math.round(metres).toLocaleString(intlLocale(), { maximumFractionDigits: 0 })} m`;
}

/** "63 km/h" — speed of a Live snapshot. */
export function formatSpeed(kmh: number): string {
  return `${Math.round(kmh).toLocaleString(intlLocale(), { maximumFractionDigits: 0 })} km/h`;
}

/** True when a memory carries Live snapshot data (altitude and/or speed). */
export function hasSnapshotData(m: { altitude_m?: number | null; speed_kmh?: number | null }): boolean {
  return m.altitude_m != null || m.speed_kmh != null;
}
