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
