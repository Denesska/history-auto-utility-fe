import { MergedWith } from '@hau/shared/services/duplicate-expense-prompt.service';
import { JournalQuota } from '../blog/models/journal-ai.model';
/**
 * Hand-written models for the Trips (road trip expenses) feature. The generated OpenAPI client
 * (`@hau/autogenapi`) is stale and must not be regenerated, so these live here.
 */

export type TripExpenseCategory =
  | 'FUEL'
  | 'ACCOMMODATION'
  | 'FOOD'
  | 'TOLLS'
  | 'PARKING'
  | 'FINES'
  | 'ACTIVITIES'
  | 'SHOPPING'
  | 'OTHER';

export type TripLocationSource = 'gps' | 'receipt' | 'manual' | 'search' | 'map' | 'live';

export interface TripCategoryTotal {
  category: TripExpenseCategory;
  total: number;
  count: number;
}

export interface TripDayTotal {
  /** 'YYYY-MM-DD' */
  date: string;
  total: number;
}

export interface TripSummary {
  /** Sum in the trip (report) currency. */
  total: number;
  expense_count: number;
  /** Expenses in a foreign currency that have no `amount_trip` yet (left out of `total`). */
  unconverted_count: number;
  by_category: TripCategoryTotal[];
  by_day: TripDayTotal[];
  first_expense_at: string | null;
  last_expense_at: string | null;
  moment_count?: number;
}

export interface TripExpense {
  id: number;
  trip_id: number;
  user_id: number;
  category: TripExpenseCategory;
  spent_at: string;
  /** False = only the day is known (spent_at is that day at 12:00 local). */
  spent_time_known?: boolean;
  description: string;
  amount: number;
  currency: string;
  amount_trip: number | null;
  exchange_rate: number | null;
  exchange_rate_date: string | null;
  fuel_liters: number | null;
  /** Odometer reading (FUEL only); feeds the linked Istoric record. */
  mileage: number | null;
  /** kWh charged (FUEL expense of an electric car / plug-in in electric mode). */
  energy_kwh: number | null;
  /** Linked Istoric fuel/charging record (FUEL expenses are kept in sync with it by the backend). */
  maintenance_record_id: number | null;
  location_name: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  location_source: TripLocationSource | null;
  notes: string | null;
  /** Linked Documents entry (TOLLS expense with a vignette). */
  document_id?: number | null;
  vignette?: TripExpenseVignette | null;
  /** Set when a create was merged into an existing entry (possible-duplicate flow). */
  merged_with?: MergedWith;
  /** False when only the author or the trip manager may delete it and the caller is neither. */
  can_delete?: boolean;
}

/** Vignette linked to a TOLLS expense (response shape). */
export interface TripExpenseVignette {
  country_code: string;
  duration_key: string | null;
  /** YYYY-MM-DD */
  start_date: string;
  /** YYYY-MM-DD */
  expiry_date: string;
}

export interface Trip {
  id: number;
  car_id: number;
  user_id: number;
  name: string;
  destination: string | null;
  start_date: string;
  end_date: string | null;
  currency: string;
  budget: number | null;
  start_mileage: number | null;
  end_mileage: number | null;
  notes: string | null;
  /** Set when the trip was marked finished (the story can only be written then); null = still open. */
  finished_at: string | null;
  created_at: string;
  updated_at: string;
  /** Id of the Jurnal entry created from this trip's story, if any. */
  journal_entry_id?: number | null;
  /** Only on `GET trip/:id`: `'unpublished'` = the story is another person's draft, not readable. */
  journal_entry_state?: 'open' | 'unpublished' | null;
  /** Only on `GET trip/:id`: false when someone else wrote the linked story. */
  journal_entry_is_author?: boolean;
  summary?: TripSummary;
  expenses?: TripExpense[];
  /** Newest first. Only on `GET trip/:id`. */
  moments?: TripMoment[];
  /** Only on `GET trip/:id`: `'car'` = through the car, `'shared'` = the trip was shared with the user. */
  access?: 'car' | 'shared';
  /** Only on `GET trip/:id`: the user may invite people (trip creator or car owner). */
  can_share?: boolean;
  /** Only on `GET trip/:id`: false = a shared-only user who cannot open the car (no Istoric, no vignette documents). */
  car_access?: boolean;
  /** Only then "delete" is offered; everyone else gets "remove for me". */
  can_delete?: boolean;
}

/** A person on a trip's share list (creator, accepted or invited). */
export interface TripShareUser {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  picture?: string | null;
}

/** One row of `GET trip/:id/access`; the first row is the creator (`id` 0, `is_owner`). */
export interface TripAccessDto {
  id: number;
  trip_id: number;
  is_owner: boolean;
  user: TripShareUser;
  invited_by: TripShareUser | null;
  pending: boolean;
  accepted_at: string | null;
  created_at: string;
}

/** `GET trip`: every trip the user can open, across cars (list-item fields + car info). */
export interface UserTripDto extends Trip {
  /** Make + model of the trip's car. */
  car_label: string;
  /** False = shared with the user, who cannot open the car (no delete). */
  car_access: boolean;
  /** Only then "delete" is offered; everyone else gets "remove for me". */
  can_delete?: boolean;
}

/** `GET trip/shared`: a trip someone else shared with the user (list-item fields + invite state). */
export interface SharedTripDto extends Trip {
  pending: boolean;
  accepted_at: string | null;
  /** Make + model of the trip's car. */
  car_label: string;
  creator: TripShareUser;
}

/**
 * A memory recorded during a trip (a view, a funny situation, a stop): a note and/or a 1-5 rating + photos,
 * optionally linked to an expense. (Named "moment" in the API.)
 */
export interface TripMoment {
  id: number;
  trip_id: number;
  user_id: number;
  happened_at: string;
  /** False = only the day is known (happened_at is that day at 12:00 local). */
  happened_time_known?: boolean;
  /** Optional: a memory needs a text or a rating. */
  text: string | null;
  /** The expense this memory belongs to, null = standalone. */
  expense_id: number | null;
  /** 1-5 stars, null = not rated. */
  rating: number | null;
  location_name: string | null;
  country_code: string | null;
  latitude: number | null;
  longitude: number | null;
  location_source: TripLocationSource | null;
  /** Snapshot from the Live screen: metres above sea level (GPS or terrain-map estimate). */
  altitude_m: number | null;
  /** Snapshot from the Live screen: speed in km/h. */
  speed_kmh: number | null;
  created_at: string;
  updated_at: string;
  /** Only the author edits a memory. */
  can_edit?: boolean;
  /** The author or the trip manager. */
  can_delete?: boolean;
}

export interface TripMomentPayload {
  happened_at: string;
  happened_time_known?: boolean;
  /** UI rule (no backend check): a memory needs a text, a rating or Live snapshot data (altitude / speed). */
  text?: string | null;
  /** `null` unlinks (backend 400 `TRIP_MOMENT_INVALID_EXPENSE` for a foreign expense). */
  expense_id?: number | null;
  rating?: number | null;
  location_name?: string | null;
  country_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_source?: TripLocationSource | null;
  /** -500..9000 */
  altitude_m?: number | null;
  /** 0..400 */
  speed_kmh?: number | null;
  /** Create only, native app: a repeat returns the first row. */
  client_id?: string;
}

/** One memory photo of a trip (`GET trip/:id/photos`); always a memory (`trip_moment`) photo. */
export interface TripPhoto {
  id: number;
  url: string;
  /** ~480px WebP for small renders; absent for older files (fall back to `url`). */
  thumb_url?: string;
  context_type: 'trip_moment';
  context_id: number;
  /** The expense the photo's memory is linked to, if any. */
  expense_id: number | null;
  taken_at: string | null;
  caption: string | null;
  location_name: string | null;
}

export interface CreateTripPayload {
  car_id: number;
  name: string;
  destination?: string | null;
  /** ISO date-time */
  start_date: string;
  end_date?: string | null;
  currency?: string;
  budget?: number | null;
  start_mileage?: number | null;
  end_mileage?: number | null;
  notes?: string | null;
}

export type UpdateTripPayload = Partial<Omit<CreateTripPayload, 'car_id'>>;

export interface TripExpensePayload {
  category: TripExpenseCategory;
  spent_at: string;
  spent_time_known?: boolean;
  description: string;
  amount: number;
  currency: string;
  fuel_liters?: number | null;
  energy_kwh?: number | null;
  mileage?: number | null;
  location_name?: string | null;
  country_code?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  location_source?: TripLocationSource | null;
  notes?: string | null;
  /** TOLLS only: also creates the vignette document. On update `null` removes the linked document. */
  vignette?: { country_code: string; duration_key: string; start_date?: string } | null;
  /** Create only, native app: a repeat returns the first row. */
  client_id?: string;
}

/** `POST trip/:id/finish` — both fields optional (defaults: today / unchanged). */
export interface TripFinishBody {
  /** ISO date-time */
  end_date?: string;
  end_mileage?: number | null;
}

export type TripHighlightKey =
  | 'countries'
  | 'distance'
  | 'days'
  | 'nights'
  | 'best_rated'
  | 'worst_rated'
  | 'priciest'
  | 'top_category'
  | 'busiest_day'
  | 'moments'
  | 'over_budget'
  | 'under_budget';

/** `GET trip/:id/highlights` — one fact about a finished trip; `params` feed the translated sentence. */
export interface TripHighlight {
  id: string;
  key: TripHighlightKey;
  params: Record<string, unknown>;
}

/** `GET geo/reverse` */
export interface GeoReverseResult {
  location_name: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  country_code: string | null;
  currency: string | null;
}

/** `POST trip/extract-receipt` — what the AI read from a receipt photo. Every field may be null. */
export interface TripReceiptExtraction {
  detected: boolean;
  category: TripExpenseCategory | null;
  /** 'YYYY-MM-DD' */
  date: string | null;
  /** 'HH:mm' */
  time: string | null;
  merchant_name: string | null;
  description: string | null;
  amount: number | null;
  currency: string | null;
  fuel_liters: number | null;
  city: string | null;
  country_code: string | null;
  location_name: string | null;
  confidence: number;
  warnings: string[];
}

export type TripStoryTone = 'funny' | 'warm' | 'short';
export type TripStoryLang = 'ro' | 'en' | 'ru';

/** One block of a generated trip story. `photos` blocks reference trip photo (upload) ids. */
export type StoryBlock =
  | { type: 'paragraph' | 'heading' | 'quote'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'photos'; photo_ids: number[] };

export interface TripStoryTag {
  label: string;
  color: string;
}

export interface TripStoryGenerateBody {
  tone: TripStoryTone;
  lang: TripStoryLang;
  /** Trip photo ids shown to the AI (max 12). */
  photo_ids?: number[];
  /** Facts the user wants in the story (max 12, each max 200 chars). */
  key_points?: string[];
  /** Things to leave out (max 500 chars). */
  leave_out?: string;
}

/** `POST trip/:id/story/generate` — nothing is saved yet. */
export interface TripStoryGenerateResult {
  title: string;
  blocks: StoryBlock[];
  tags: TripStoryTag[];
  quota: JournalQuota;
}

export interface TripStorySaveBody {
  title: string;
  blocks: StoryBlock[];
  tags?: TripStoryTag[];
  cover_photo_id?: number;
}
