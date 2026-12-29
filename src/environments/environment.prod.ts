// firebase.json is gitignored (contains real secrets, shared across dev/test/prod for now) — see firebase.example.json for the expected shape.
import firebaseConfig from './firebase.json';
// relay.json is gitignored (holds the unguessable nav-relay slug shared with the car) — see relay.example.json.
// Public builds (production, android-play, ios-appstore) swap it for relay.example.json (empty slug, feature off);
// only the private `production,private-relay` build reads the real file.
import relayConfig from './relay.json';

export const environment = {
  production: true,
  envName: 'prod' as 'dev' | 'test' | 'prod',
  // Business UI (business login, organizations) is temporarily hidden while it is being
  // reworked; set to true to bring all of it back. The backend is unchanged.
  showBusiness: false,
  apiUrl: 'https://api.denhau.ro/api',
  imageBaseUrl: 'https://api.denhau.ro',
  firebase: firebaseConfig,
  navRelaySlug: relayConfig.slug,
};