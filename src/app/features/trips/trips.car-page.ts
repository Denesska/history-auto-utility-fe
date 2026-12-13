import { Provider } from '@angular/core';
import { CARS_ROUTES } from '@hau/features/cars';
import { provideCarTabs } from '@hau/core/car-page/car-page.contributions';
import { isCarTabActive } from '@hau/shared/utils/car-tab-active.util';
import { TRIPS_ROUTES } from './trips.routes.const';

/**
 * Trips' car-page contribution (see `core/car-page/FEATURE.md`): the "Călătorii" hub tile and
 * sidebar subnav entry, personal context only. Not behind an organization feature switch.
 * `isActive` matches the list and the trip detail (`calatorii/:tripId`) alike.
 */
export function provideTripsCarPage(): Provider {
  return provideCarTabs(() => [
    {
      id: 'calatorii',
      feature: null,
      scope: ['personal'],
      labelKey: 'trips.tab',
      icon: 'map-outline',
      order: 35,
      link: (carId: number) => ({
        commands: [`${CARS_ROUTES.details.fullPath}/${carId}/${TRIPS_ROUTES.list.path}`],
      }),
      isActive: (url: string, carId: number) =>
        isCarTabActive(url, carId, TRIPS_ROUTES.list.path),
    },
  ]);
}
