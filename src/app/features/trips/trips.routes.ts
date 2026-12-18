import { Routes } from '@angular/router';
import { TRIPS_ROOT_ROUTES } from './trips.routes.const';

/**
 * Root trip routes, mounted by the shell (`features/main/main.routes.ts`) at `/main/trips`: a trip's report
 * without its car in the URL (so a user the trip was shared with, who cannot open the car, can open it) and
 * the trip share page. Personal context only (ACCOUNT-CONTEXT.md).
 */
export const tripsRoutes: Routes = [
  // Before ':tripId' so "live" is not read as a trip id.
  {
    path: TRIPS_ROOT_ROUTES.live.path,
    data: { scope: ['personal'] },
    loadComponent: () => import('./trip-live/trip-live.component').then(mod => mod.TripLiveComponent),
  },
  {
    path: TRIPS_ROOT_ROUTES.detail.path,
    data: { scope: ['personal'] },
    loadComponent: () => import('./trip-detail/trip-detail.component').then(mod => mod.TripDetailComponent),
  },
  {
    path: TRIPS_ROOT_ROUTES.share.path,
    data: { scope: ['personal'] },
    loadComponent: () => import('./trip-sharing/trip-sharing-page.component').then(mod => mod.TripSharingPageComponent),
  },
];
