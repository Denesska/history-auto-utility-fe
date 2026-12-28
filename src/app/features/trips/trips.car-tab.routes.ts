import { Routes } from '@angular/router';
import { TRIPS_ROUTES } from './trips.routes.const';

/**
 * Trips' own car-tab routes — the trip list and one trip's report — mounted by the shell
 * (`features/main/main.routes.ts`) at the same `cars/details` prefix as the other car tabs
 * (see `features/maintenance/maintenance.car-tab.routes.ts` for why `:id` is combined with the
 * final segment into ONE route). Personal context only (ACCOUNT-CONTEXT.md).
 */
export const tripsCarTabRoutes: Routes = [
  {
    path: `:id/${TRIPS_ROUTES.list.path}`,
    data: { navTab: 'car', scope: ['personal'], feature: 'trips' },
    loadComponent: () => import('./trips-list/trips-list.component').then(mod => mod.TripsListComponent),
  },
  {
    path: `:id/${TRIPS_ROUTES.detail.path}`,
    data: { navTab: 'car', scope: ['personal'], feature: 'trips' },
    loadComponent: () => import('./trip-detail/trip-detail.component').then(mod => mod.TripDetailComponent),
  },
];
