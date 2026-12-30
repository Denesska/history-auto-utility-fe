import { computed, EnvironmentProviders, inject, provideEnvironmentInitializer, Provider } from '@angular/core';
import { NavController } from '@ionic/angular';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { provideNavDestinations } from '@hau/core/navigation/nav-destinations';
import { provideNavTakeover } from '@hau/core/navigation/nav-takeover';
import { OngoingTripService } from './ongoing-trip.service';
import { isTripReportUrl } from './ongoing-trip.util';
import { TripOutboxService } from './trip-outbox.service';
import { tripRootPath } from './trips.routes.const';

/**
 * Trips' nav destination (see core/navigation/BOTTOM-BAR.md): a `car`-kind destination reusing the
 * `calatorii` car tab (`trips.car-page.ts`), with the all-cars page `/main/trips`. Personal only.
 */
export function provideTripsNav(): Provider {
  return provideNavDestinations(() => [
    {
      id: 'trips',
      feature: 'trips',
      scope: ['personal'],
      labelKey: 'trips.tab',
      icon: 'map-outline',
      kind: 'car',
      carTabId: 'calatorii',
      allLink: () => ({ commands: [HAU_ROUTES.trips.fullPath] }),
    },
  ]);
}

/** Starts the sender of what was saved without signal, so it runs without any trip page being open. */
export function provideTripsOutbox(): EnvironmentProviders {
  return provideEnvironmentInitializer(() => void inject(TripOutboxService));
}

/**
 * While a trip is ongoing, Trips takes the bottom bar's last slot and the shell's centre "+" adds an
 * expense to that trip, except on a trip report, which keeps its own action (see core/navigation/BOTTOM-BAR.md).
 */
export function provideTripsTakeover(): Provider {
  return provideNavTakeover(() => {
    const ongoing = inject(OngoingTripService).ongoing;
    const navCtrl = inject(NavController);
    return computed(() => {
      const trip = ongoing();
      if (!trip) return null;
      return {
        destinationId: 'trips',
        fab: {
          run: () => void navCtrl.navigateForward(tripRootPath(trip.id), { queryParams: { addExpense: 1 } }),
          ariaLabelKey: 'trips.detail.addExpense',
          description: trip.name,
        },
        carId: trip.car_id,
        pageKeepsFab: isTripReportUrl,
      };
    });
  });
}
