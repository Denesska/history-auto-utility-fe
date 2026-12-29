# Saved data without signal

## Functionality

In the phone app, the garage and the trips you have opened before stay readable with no
signal or a very weak one. A slim banner at the top says so and shows when the data was
saved ("No signal. You're seeing data saved at 14:05.", with the date if it was not today).

- What is kept: the garage (and the app's basic data), the trip lists, and each trip you
  opened, with its expenses, memories, photo list and highlights.
- Photos themselves are not kept; without signal a neutral placeholder is shown instead.
- New trip expenses and memories (also from the Live screen) can be added without signal: they
  are kept on the phone and sent when the signal returns (see the Trips documentation).
  Everything else, including editing and deleting, still needs a connection.
- On a weak signal the saved data is shown after a few seconds; when the answer arrives, the
  screen refreshes with it.
- When the signal returns, or you come back to the app, the screen you are on refreshes by
  itself. An open form stays as it is.
- Saved data is kept for at most 30 days, separately for each account and for personal and
  each company. Logging out or changing account erases it.
- Entries not sent yet are not erased when a session ends by itself; they are sent after the
  same user signs in again. Logging out asks first and then deletes them.
- After you edit a trip, the older saved version of trips is only used when there is no
  answer at all.

In a browser nothing is saved.

## Implementation

- `offline-cache.enabled.ts`: `OFFLINE_CACHE_ENABLED` token (`Capacitor.isNativePlatform()`);
  specs override it.
- `offline-cache.interceptor.ts`: first interceptor in `main.ts`, so it sees the outcome after
  `authErrorInterceptor`'s refresh and retry (a refresh that fails without signal ends as
  status 0 and falls back; a 401 never does).
  - Allow-list (`SAVED_PATHS`, exact paths): `app-data/initial` (carries `enabled_features`),
    `trip`, `trip/shared`, `trip/car/:id`, `trip/:id`, `trip/:id/photos`, `trip/:id/highlights`.
  - Key: `<token sub>|p|` or `<token sub>|o<orgId>|` + path and query. Unknown user or context:
    pass through, nothing read or written.
  - Network first; every 2xx is saved. Copy returned on status 0/502/503/504, after
    `SLOW_ANSWER_MS` (6 s; the request keeps running and its answer is only saved), or at once
    when `navigator.onLine` is false. No copy: original behaviour and error.
  - 403/404 on a trip removes that trip's copies. A successful write under `trip` marks all trip
    copies of that user and context `outdated` (write requests do not always carry the trip id):
    not used by the 6 s limit, still used when there is no answer. Deleting a trip removes its copies.
- `offline-store.service.ts`: `OfflineStore`, IndexedDB `hau-offline` / `responses`. 30 days,
  60 entries (the bootstrap entry is not counted or dropped). Operations are serialized, time out
  after 3 s and never throw. `staleSince` drives the banner; `reload$` fires on `online` / app
  foreground while it is set; `clear()` is called by `AuthService` (see `features/auth/FEATURE.md`)
  and never touches the outbox.
- Late answers: an answer arriving after the copy was already shown is saved, its key is marked
  "late, fresh" and `reload$` fires (debounced 500 ms, only while visible). For 60 s the
  interceptor serves that key from the store, as fresh, without a network call. An identical body
  only clears the banner; at most one reload per key until an answer arrives in time, so a
  permanently slow network cannot loop.
- `offline-db.ts`: the `hau-offline` database, version 2 (`responses`, `outbox`).
- `offline-scope.ts`: user id and context of the current session.
- `outbox.store.ts`: `OutboxStore`, unsent creates with their photo blobs, keyed by `client_id`.
  A failed write is reported (`add` returns false). Generic storage only; sending lives in
  `features/trips` (`TripOutboxService`).
- `unsent-logout.service.ts`: asked by every explicit logout button before the session is reset.
- `offline-banner.component.ts`: rendered by `MainComponent` inside `ion-header`, so pages get
  their top clearance from the measured header height.
- Broken images: `shared/directive/image-fallback.directive.ts` (`appImageFallback`).
- Reload consumers: `MainComponent` (bootstrap), `TripsListComponent`, `TripDetailComponent`
  (not while a panel is open), `SharedTripsSectionComponent`, `OngoingTripService`.

### Known limitations

- Only trip writes mark copies outdated; after editing a car, the saved garage can show the old
  values if signal drops before the next bootstrap load.
- The banner is cleared by any fresh allow-listed answer, even if part of the screen still shows
  saved data.
- `context-scope.guard` waits 4 s for feature switches, a saved bootstrap on weak signal comes at
  6 s; until then features count as enabled.
