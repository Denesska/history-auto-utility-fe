import { HAU_ROUTES } from '@hau/app.routes.const';

/** Path segments of the car-scoped Trips tab (mounted under `/main/cars/details`). */
export const TRIPS_ROUTES = {
  /** `:id/calatorii` — the car's trip list. */
  list: {
    path: 'calatorii',
  },
  /** `:id/calatorii/:tripId` — one trip's report. */
  detail: {
    path: 'calatorii/:tripId',
  },
};

/** `/main/cars/details/:carId/calatorii` */
export function tripsListPath(carId: number): string {
  return `/main/cars/details/${carId}/${TRIPS_ROUTES.list.path}`;
}

/** `/main/cars/details/:carId/calatorii/:tripId` */
export function tripDetailPath(carId: number, tripId: number): string {
  return `${tripsListPath(carId)}/${tripId}`;
}

/**
 * Root (car-independent) trip routes, mounted at `/main/trips` — the way a trip is opened by someone it was
 * shared with (they have no access to the car page), and the one place the share page lives.
 */
export const TRIPS_ROOT_ROUTES = {
  /** `live` — the Live screen (position, speed, altitude + "Save moment"); optional `?tripId=`. Registered before `:tripId`. */
  live: { path: 'live' },
  /** `:tripId` — the trip's report (same page as the car-tab one). */
  detail: { path: ':tripId' },
  /** `:tripId/partajare` — who the trip is shared with. */
  share: { path: ':tripId/partajare' },
};

/** `/main/trips/:tripId` */
export function tripRootPath(tripId: number): string {
  return `${HAU_ROUTES.trips.fullPath}/${tripId}`;
}

/** `/main/trips/:tripId/partajare` */
export function tripSharePath(tripId: number): string {
  return `${tripRootPath(tripId)}/partajare`;
}

/** `/main/trips/live` — pass `{ queryParams: { tripId } }` to pre-select the trip the snapshot is saved to. */
export function tripLivePath(): string {
  return `${HAU_ROUTES.trips.fullPath}/${TRIPS_ROOT_ROUTES.live.path}`;
}
