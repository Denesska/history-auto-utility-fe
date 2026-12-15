import { inject, Provider } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { map, startWith, switchMap } from 'rxjs';
import { CARS_ROUTES } from '@hau/features/cars';
import { provideCarTabs } from '@hau/core/car-page/car-page.contributions';
import { isCarTabActive } from '@hau/shared/utils/car-tab-active.util';
import { TripsService } from './trips.service';
import { isTripOngoing } from './trips.util';
import { TRIPS_ROUTES } from './trips.routes.const';

/**
 * Trips' car-page contribution (see `core/car-page/FEATURE.md`): the "Călătorii" hub tile and
 * sidebar subnav entry, personal context only. Not behind an organization feature switch.
 * Second line (`subLabel`, not a plain count): "Ongoing: <name>" while an unfinished trip has started,
 * otherwise the trip count with per-language plural forms; re-fetched whenever a trip changes.
 * `isActive` matches the list and the trip detail (`calatorii/:tripId`) alike.
 */
export function provideTripsCarPage(): Provider {
  return provideCarTabs(() => {
    const tripsService = inject(TripsService);
    const transloco = inject(TranslocoService);
    return [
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
        subLabel: (carId: number) =>
          tripsService.tripsChanged$.pipe(
            startWith(undefined),
            switchMap(() => tripsService.getTripsForCar(carId)),
            map(trips => {
              const ongoing = trips.find(t => !t.finished_at && isTripOngoing(t));
              if (ongoing) return { text: transloco.translate('trips.hubOngoing', { name: ongoing.name }) };
              // en/ro/ru plural categories (CLDR); every category has a key in each language file.
              const form = new Intl.PluralRules(transloco.getActiveLang()).select(trips.length);
              return { text: transloco.translate(`trips.hubCount.${form}`, { count: trips.length }) };
            }),
          ),
      },
    ];
  });
}
