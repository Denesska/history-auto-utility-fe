/**
 * Public entry point for the trips feature. Other features and the shell
 * must import trips only through this barrel — never via a deep
 * `@hau/features/trips/**` path. See "Feature boundaries" in CLAUDE.md.
 *
 * Route arrays (trips.car-tab.routes.ts) and lazy-loaded pages are NOT
 * exported here — the shell lazy-loads them by relative path (loadChildren).
 */
export { provideTripsCarPage } from './trips.car-page';
export { TripsService } from './trips.service';
export { provideTripsNav, provideTripsOutbox, provideTripsTakeover } from './trips.nav';
export { tripRootPath } from './trips.routes.const';
export { SharedTripsSectionComponent } from './shared-trips-section/shared-trips-section.component';
