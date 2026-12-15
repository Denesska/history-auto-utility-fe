# Place field (`<app-place-field>`)

## Functionality

A place input for forms where the user records where something happened (trip expenses and memories):

- Typing at least two letters searches places on OpenStreetMap (hotels, petrol stations, restaurants, towns, streets) after a short pause. Each suggestion shows the name, a second line with the address / city / country and a small icon for the kind of place.
- Picking a suggestion saves the exact position and country. A small "On map" mark appears on the field to show the place has coordinates.
- Text that is not picked from the list is still accepted and saved as a plain name; a hint under the field says "Pick a suggestion to save the exact location".
- Under the field: "Use my current location" (reads the phone's GPS) and "Pick on map" (opens the map picker, see `map-picker/FEATURE.md`).
- "Use my current location" explains failures under the field in plain words: location blocked for the site in the browser (with the steps to allow it again; the browser never re-asks by itself), app permission off on the phone (with an "Open settings" button), location switched off on the phone, no position in time, or a device that can't share its location. The message disappears on the next attempt or when a place is chosen.
- Suggestions are ranked around where the user probably is (for trips: the last place recorded in the trip).

## Implementation

- Code: `shared/component/place-field/` (`place-field.component.*`, `place-search.ts`). Geo API: `core/geo/geo-api.service.ts` (`GeoApiService.search/reverse`, `GET /api/geo/search`, `/api/geo/reverse`; search errors resolve to an empty list), models `core/geo/geo.model.ts` (`PlaceValue`, `PlaceSource = gps|receipt|manual|search|map|live`, `GeoBias`). Strings: `shared.placeField.*`.
- Inputs `value: PlaceValue | null`, `bias`, `label`, `placeholder`, `statusHint` (host status line, replaces the pick hint), `locating`, `showLocate`; outputs `valueChange`, `locate`. The component does NOT read the GPS itself: the host owns that flow (keep-vs-override rules differ per form) and just passes `locating` / `statusHint`.
- It wraps its own `<app-form-field>` (the chips have to sit below the box) and forwards `[fieldLabelExtra]` content (`ngProjectAs`) so hosts can still show "From receipt" / "From photo" tags.
- Built on `<app-autocomplete>` in `remote` + `freeText` mode (new inputs `freeText`, `text`, `loading`; options may carry `sub` and `icon`). `PlaceSearch` = debounce 350 ms, min 2 chars, `switchMap` (stale requests cancelled), shared with the map picker. Typing emits a `manual` value with no coordinates (so edited text never keeps stale coordinates); clearing emits `null`.
- The two pills are `<app-quick-chips>` (`shared/component/quick-chips/`). New input `locateReason: GeoFailReason | null` (from `core/device/geolocation.service.ts`): the host sets it only for the explicit locate action (automatic bill / EXIF GPS stays quiet) and clears it on the next attempt and in its `onPlaceChange`. The field renders `shared.placeField.locate.<reason>` in a `role="alert"` block (replaces `statusHint` while set); for `denied-permanently` on a native platform it adds an "Open settings" pill -> `GeolocationService.openAppSettings()` (`capacitor-native-settings`, app details page on Android, app settings on iOS).
- The map picker is lazy: `openMap()` does `await import('.../map-picker.component')` and `ViewContainerRef.createComponent` into `#mapHost`, so Leaflet (and its CSS) is a separate chunk fetched on the first "Pick on map" (the chip shows a spinner meanwhile). The ref is destroyed on confirm / close / host destroy. `map-picker` is imported as a type only here; don't add a value import back.
- Optional `suggestion: PlaceValue | null` input adds a third chip "Last place: {name}" (`shared.placeField.lastPlace`, `time-outline`); tapping emits it via `valueChange`; hidden when it equals the current value. Used by the trip panels.
