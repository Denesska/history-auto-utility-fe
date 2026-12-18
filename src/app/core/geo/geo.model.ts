/** How a place was set: GPS fix, receipt scan, typed free text, picked from the search list, or placed on the map. */
export type PlaceSource = 'gps' | 'receipt' | 'manual' | 'search' | 'map' | 'live';

/** A place as the place field / map picker work with it. No coordinates = free text only. */
export interface PlaceValue {
  name: string;
  /** Secondary line (city, region, country) when known. */
  label: string | null;
  lat: number | null;
  lng: number | null;
  country_code: string | null;
  currency: string | null;
  source: PlaceSource;
}

export interface GeoBias {
  lat: number;
  lng: number;
}

/** One hit of `GET /api/geo/search`. */
export interface GeoSearchResult {
  id: string;
  name: string;
  label: string;
  kind: string | null;
  lat: number;
  lng: number;
  city: string | null;
  country: string | null;
  country_code: string | null;
  currency: string | null;
}

/** `GET /api/geo/reverse` */
export interface GeoReverseResponse {
  location_name: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  country_code: string | null;
  currency: string | null;
  label?: string | null;
  name?: string | null;
}
