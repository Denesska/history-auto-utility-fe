// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

// firebase.json is gitignored (contains real secrets, shared across dev/test/prod for now) — see firebase.example.json for the expected shape.
import firebaseConfig from './firebase.json';
// relay.json is gitignored (holds the unguessable nav-relay slug shared with the car) — see relay.example.json.
import relayConfig from './relay.json';

export const environment = {
  production: false,
  envName: 'dev' as 'dev' | 'test' | 'prod',
  // Business UI (business login, organizations) is temporarily hidden while it is being
  // reworked; set to true to bring all of it back. The backend is unchanged.
  showBusiness: true,
  apiUrl: 'https://dev.denhau.ro/api',
  imageBaseUrl: 'https://dev.denhau.ro',
  firebase: firebaseConfig,
  navRelaySlug: relayConfig.slug,
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
