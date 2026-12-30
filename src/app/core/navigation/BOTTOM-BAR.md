# Mobile bottom bar

The single reference for the phone bottom tab bar: its slots, the centre "+" and the temporary
takeover during a trip. Back/history, overlay back and single-car mode are in `FEATURE.md` next to
this file; the Settings editor is described in `features/settings/FEATURE.md`.

## Functionality

### Slots

- The bar holds **1 to 3 destinations chosen by the user**, then a fixed **Account** tab. A round
  **"+"** button sits in the middle; the slots are split around it (with 3 chosen: 2 on the left,
  1 plus Account on the right). It exists on phone-width screens only; wide screens use the sidebar.
- Available destinations: Garage, Documents, History, Plan, Reports, Journal, Notes, Wishlist,
  Trips (personal account), Contracts (not for Drivers and Finance) and, in a business account,
  Suppliers, Organization and Fleet costs. A destination whose feature is switched off is not offered.
- **Defaults** (nothing chosen yet): Garage, Reports, Journal. If none of the chosen items is
  available any more, the defaults apply; if none of those is either, Garage alone.
- With exactly one car, Garage reads "My car" and opens that car.
- The choice is separate for the personal account and for each organization, and is made in
  Settings ("Customize bottom bar"): destination and car per slot, drag to reorder, reset to default.
- The Account tab shows a red badge with the number of unread notifications.

### Which car a slot opens

Documents, History, Plan, Notes, Wishlist, Journal and Trips belong to a car. Documents, History,
Notes, Journal and Trips also have a page for all cars, so their slot can be set to **"All cars"**.

With several active cars, a slot opens, in this order:

1. "All cars", if the slot was set to it;
2. the car assigned to the slot, if it is still accessible;
3. otherwise the favourite car;
4. otherwise "All cars", where the destination has such a page;
5. otherwise the first active car.

With one active car every such slot opens that car. A tap never asks which car. The favourite car
is set with the star on a car or from the dropdown in Settings.

### When the bar is hidden

- On a car's screens (car page and its tabs, records, edit forms). Two exceptions keep it: the car's
  own page in single-car mode ("My car", no back button), and a car tab that is in the bar **for that
  same car** (for example Documents assigned to this car).
- While adding a vehicle, or reading, writing or editing a Journal entry.
- On the Journal filtered to one car, unless Journal for that car is in the bar.
- On a single document (view, add, edit) and inside a contract (wizard, detail).
- On the Suppliers, Organization, Fleet costs and Admin screens, even when opened from a bar slot.

### The "+" button

It does the main "add" of the screen you are on. When there is nothing to add it is shown greyed
out and does nothing. While the bar is shown and the screen has something to add, the screen's
bottom-right "+" is hidden, so there is only ever one "+".

| Screen | "+" does |
|---|---|
| Garage | Add vehicle (business: organization admins only, otherwise disabled) |
| Documents (all cars or one car) | Add document |
| History (all cars or one car) | Add maintenance record |
| Journal (all cars or one car) | New entry, for that car if filtered |
| Notes (all cars or one car) | New note |
| Wishlist | New wish |
| Trips list | New trip |
| Contracts | New contract |
| A trip's report | Add expense, or add memory on the Diary tab |
| Car page (single-car mode) | Opens the car's "…" add actions |
| Plan, Reports, Account/Settings and other screens with nothing to add | Disabled |

### During a trip

A trip is in progress from its start date until the user finishes it, even if its planned end date
has passed (personal account only; with several, the one started most recently). While it is:

- **Trips appears automatically in the last slot, just before Account.** With 3 chosen items the
  third one is temporarily replaced; with fewer, Trips is added. If Trips was already chosen, it
  moves to the last slot. It always opens the trips of all cars.
- **The "+" adds an expense to the trip in progress**, on every screen that shows the bar, except
  a trip's own report, which keeps its own action. It opens that trip with the new expense form.
- **On a screen with its own "add"**, tapping "+" first opens a small sheet at the bottom: the trip
  expense (with the trip's name), then the screen's action (for example "Add document"), and
  Cancel. On a screen with nothing to add, "+" goes straight to the trip expense. There is never a
  second "+" on the screen. Back closes the sheet.
- **Add forms start on the trip's car** instead of the favourite one (new document, maintenance
  record, note or trip), as long as you can add to that car. A car filter on the screen still wins.
  You can change the car in the form.
- Nothing is saved: when the trip ends, the bar returns to your own choice. Settings keeps showing
  your own choice the whole time.

## Implementation

### Files

| What | Where |
|---|---|
| Destination contract, `MAX_BOTTOM_BAR_ITEMS` | `core/navigation/nav-destinations.ts` |
| Visibility filtering, the core-owned Garage | `core/navigation/navigation-destinations.service.ts` |
| Resolution, preferences, displayed bar | `core/navigation/navigation-preferences.service.ts` |
| Takeover contract and `applyTakeover` (+ spec) | `core/navigation/nav-takeover.ts` |
| REST client | `core/navigation/navigation-prefs-api.service.ts` |
| "+" actions | `core/fab-action.service.ts` |
| Bar rendering, hiding, taps | `features/main/main.component.{ts,html,scss}` |
| Registration | `features/main/main.routes.ts` |
| Editor | `features/settings/bottom-bar-editor-panel/` |

### Nav destinations registry

- **Contract**: `NavDestination` (`id`, `feature` — a `FeatureKey` or `null`, `labelKey`, `icon`,
  optional `scope`/`orgRoles`, `kind: 'global' | 'car'`, `link()` for a `global` one, `carTabId` for
  a `car` one, optional `allLink()`). `NAV_DESTINATIONS` is a multi `InjectionToken`;
  `provideNavDestinations(factory)` registers one feature's list, same multi-provider/flatten
  convention as `CAR_TABS`/`CAR_ACTIONS` (`core/car-page/car-page.contributions.ts`). `factory` runs
  inside DI, so it may `inject()` what a `link()` needs (`organization.nav.ts` injects
  `SessionContextService` for the fleet-cost route).
- **A `car` destination has no `link`**: `carTabId` names the `CarTabContribution`, and the resolver
  calls `CarPageContributionsService.tabById(carTabId).link(carId)`, so the tab's route has one
  source of truth. Its `feature`/`scope` must match the tab's.
- **`NavigationDestinationsService`** filters like `CarPageContributionsService` does (`fitsContext`
  + `FeatureService`, a `feature`-tagged entry is held back until `FeatureService.loaded()`), exposed
  as `visibleDestinations()` / `resolve(id)`. Garage (`GARAGE_DESTINATION_ID`) is hardcoded there.
- **Registration** (`features/main/main.routes.ts`): `provideMaintenanceNav()` (history, plan),
  `provideDocumentsNav()`, `provideCarsNav()` (notes, wishlist), `provideReportsNav()`,
  `provideBlogNav()` (journal), `provideSupplierNav()`, `provideOrganizationNav()` (organization,
  fleet-cost), `provideSaleContractNav()`, and trips' `provideTripsNav()`. Each is exported from the
  feature's `index.ts`.
- **All-cars pages** (`allLink`): history `/main/maintenance`, documents `/main/documents`, notes
  `/main/notes`, journal `/main/blog`, trips `/main/trips`. Trips is `car`-kind (`carTabId:
  'calatorii'`, `features/trips/trips.nav.ts`). Plan and Wishlist have none.
- Journal is `kind: 'car'` with `carTabId: 'jurnal'`. That tab's `isActive` is a path+query check
  (`/main/blog?carId=`), not the `cars/details/:id/<segment>` shape. The desktop sidebar's "Jurnal"
  is a separate `NavItem` and stays unfiltered.
- `NavigationDestinationsService` and `NavigationPreferencesService` are **not** `providedIn: 'root'`:
  both are provided on the `main.routes.ts` root route, where the tokens are registered.

### `NavigationPreferencesService`

- Signals: `bottomBarIds()` (raw stored ids or `null`), `favoriteCarId()`, `resolvedBottomBar()`
  (the user's own slots, `ResolvedBottomBarEntry { rawId, destination, carId, isAll }`),
  `activeTakeover()` and `displayedBottomBar()` (what the shell renders).
- `resolveBottomBarEntries()` is the pure resolver, also used by the editor's "Reset to default".
  Unknown/hidden ids are dropped; fallback `['garage','reports','journal']`, then `['garage']`;
  capped at `MAX_BOTTOM_BAR_ITEMS`. `carId` is `null` for non-car entries, "all" entries, or when
  there are no active cars (a tap then does nothing).
- Methods: `setFavoriteCar(id)` (self-subscribing), `toggleFavorite(carId)`, `isFavorite(carId)`,
  `availableDestinations()`, and `setBottomBar(ids)`, which returns an `Observable<void>` and does
  **not** subscribe: the editor needs to know when the PUT settles, so a new caller must subscribe.
  A failed PUT from either setter flips `saveError` (`clearSaveError()`); Settings shows a toast,
  the car hub's star ignores it.

### Where preferences are stored

- Backend, per session context (personal or each organization), through
  `GET`/`PUT /api/user-settings/navigation`: `{ bottom_bar: string[] | null, favorite_car_id }`.
  The frontend never names the context. See "Navigation preferences" in `ACCOUNT-CONTEXT.md`.
- A stored id is `'<destId>'`, `'<destId>:<carId>'` or `'<destId>:all'` (`parseBottomBarId`). The
  backend validates the shape only (`^[a-z][a-z0-9_:-]{0,40}$`). `null` means "always the defaults".
- Initial values come from the bootstrap response's `navigation` field (`BootstrapResponseDto` →
  `BootstrapState` → `BootstrapFacade.navigation$`). A `set*` call updates a local signal at once;
  it wins over bootstrap until `SessionReset` clears it.

### Visibility

- `MainComponent.hideBottomNav` lists the hidden routes; `.hau-bottom-tabs` and `.hau-fab` are also
  `display: none` at >=1024px. The shell reports visibility to `DeviceContextService`
  (`setBottomBarVisible`), which publishes the clearance variables (`core/device/FEATURE.md`).
- `isScopedCarBottomBarRoute` covers both car-route exceptions: the hub root in single-car mode, or
  a `displayedBottomBar()` entry of `kind: 'car'` whose `carId` equals the route's and whose tab
  `isActive(url, carId)` (exact tab route only, never a child such as a record or `/edit`).
  `isScopedBlogBottomBarRoute` is the same for `/main/blog?carId=`. `showBackButton` is false on the
  single-car hub.
- An "all cars" slot reads active when the path equals its `allLink` with no `?carId=`.

### The "+" and page actions

- `FabActionService`: a routed page calls `set({ run, ariaLabelKey })` in `ionViewWillEnter` and
  `clear()` in `ionViewWillLeave` (register unconditionally; whether it is reachable is decided by
  `hideBottomNav`). `takeover`/`setTakeover()` is the shell's takeover action; `choices` =
  `[takeover, action]` without the nulls drives the shell button: none = disabled, one = tap runs
  it, two (`needsChoice`) = tap opens `features/main/fab-choice-sheet/` (rows labelled by
  `ariaLabelKey`, optional plain `description`). The sheet closes on a choice, Cancel/backdrop/Back,
  navigation, and when `needsChoice` turns false (e.g. the takeover ends).
- A page-local `ion-fab` is only for where the bar is hidden (car-scoped routes); a screen that
  always has the bar needs none.
- Every page-local `ion-fab` is wrapped in `@if (!device.pageFabHidden())`. `pageFabHidden` = bar
  visible AND page action registered, takeover or not; `<html data-shell-fab>` follows the
  registration, so `global.scss` trims the page's bottom padding only then.

### Trip takeover (and any future takeover)

- Contract `NavTakeover { destinationId, fab, pageKeepsFab(url), carId? }`; a feature registers a
  `Signal<NavTakeover | null>` with `provideNavTakeover(factory)` on the `main.routes.ts` providers
  (multi token `NAV_TAKEOVER`). `core/` never imports the feature; trips fills the contract in.
- `activeTakeover` is the first non-null signal, or null if its destination is not visible.
- `applyTakeover()` drops any slot of that destination, keeps the first 2 others, and appends
  `{ rawId: '<id>:all', isAll: true }`, even with a single car. The destination must have `allLink`.
- `resolvedBottomBar` stays untouched: the Settings preview and editor read it, so a takeover can
  never be saved. Everything in the shell reads `displayedBottomBar`, including the car-route
  exceptions, so a tab of the temporarily replaced slot hides the bar for the duration.
- `MainComponent` has an effect that sets `fabAction.setTakeover(fab)`, or `null` when
  `pageKeepsFab(currentUrl)`; it re-runs on takeover changes and navigation, and is cleared on destroy.
- Trips' side (`provideTripsTakeover()`, `OngoingTripService`, `ongoing-trip.util.ts`): see
  `features/trips/FEATURE.md`. The "+" opens `/main/trips/:id?addExpense=1`.
- **Add forms' default car**: `NavigationPreferencesService.defaultAddCarId` = active takeover's
  `carId` (trips: the ongoing trip's car) ?? favourite. Each form picks with `pickAddCarId(candidates,
  allowed)` (`nav-takeover.ts`): first candidate it can offer (screen filter, `defaultAddCarId`,
  favourite), else the first car. Used by `documents-form`, `add-maintenance-panel`,
  `notes-all-page` and `trips-list`; the bar and Settings keep using `favoriteCarId`.
- The takeover factory must not depend on `NavigationPreferencesService` (circular DI).

## How to add a feature to the bottom bar

1. **Feature key**: make sure the feature has a `FeatureKey` (`core/features/feature-keys.ts`,
   and its backend switch), or use `feature: null` if it can't be switched off.
2. **Car tab** (only for `kind: 'car'`): the feature needs a `CarTabContribution` with `link` and
   `isActive` (`provideXCarPage()`, see `core/car-page/FEATURE.md`).
3. **Destination**: write `x.nav.ts` with `provideXNav()` using `provideNavDestinations()`. Give it
   `allLink` if there is an all-cars page (required for a takeover). Export it from `index.ts`.
4. **Register** `provideXNav()` in the providers of `features/main/main.routes.ts`.
5. **Icon**: register it with `addIcons()` in `main.component.ts` (bar) and
   `settings.component.ts` (the editor row's preview).
6. **Translations**: the `labelKey` in every `assets/i18n/*.json`.
7. **Page actions**: an add screen registers with `FabActionService`; give it a guarded `ion-fab`
   only if it can appear without the bar (above). The `ariaLabelKey` doubles as a visible row label.
8. **Scope**: set `scope`/`orgRoles` to match the route's `data`, and update `ACCOUNT-CONTEXT.md`.
9. Check `MainComponent.hideBottomNav` and `TOP_LEVEL_ROUTES`: a new main screen should keep the
   bar and have no back button. Add a sidebar `NavItem` for desktop, and its path to
   `EXIT_ROOT_ROUTES` in `app.component.ts` (Android double-back-to-exit).

A car tab or route alone does not put a feature in the picker: Trips was missing from it precisely
because it had no `provideTripsNav()`.
