# Map picker (`<app-map-picker>`)

## Functionality

A full-screen map for choosing a place:

- The map opens on the current place, else around the last known place / the device position, else on Europe.
- A pin stays fixed in the centre; the user moves the map under it. A card at the bottom shows the name of the spot under the pin (looked up a moment after the map stops moving).
- A search box at the top jumps the map to a searched place.
- The checkmark in the top bar confirms (the place is saved with the pin's exact coordinates); the cross closes without changing anything.
- Your own position is shown as a blue dot with a pale circle for how precise it is, and keeps updating while the map is open. The first time a position arrives the map centres on it, unless the place already has coordinates or you already moved the map.
- A "my location" button above the zoom buttons jumps the map (and the pin) to your position. If the position is not known yet it shows a spinner and jumps as soon as it arrives. If location is blocked or switched off, a short message explains why (with an "Open settings" shortcut in the app when the permission is off).
- When the position is imprecise (worse than 100 m) a small "Approximate location" note with the margin is shown.
- Indoors the position comes from Wi-Fi and mobile networks and is approximate (it needs Wi-Fi switched on and, on Android, "Google Location Accuracy"); outdoors the GPS refines it.
- The map is OpenStreetMap, with its "(c) OpenStreetMap contributors" credit always visible.

## Implementation

- The panel header (title + close/confirm buttons) floats over the map tiles, so `map-picker.component.scss` gives it a mostly opaque surface bar with blur and filled round buttons (theme tokens, readable in light and dark). Bottom card/search already use `--hau-surface`.

- Code: `shared/component/map-picker/`. Opened by `<app-place-field>` through a lazy `import()` + `createComponent` (Leaflet is its own chunk, loaded on the first open), inside an `<app-fullscreen-panel>` (close in `fspStart`, checkmark in `fspEnd`). Inputs `value`, `bias`; outputs `confirmed(PlaceValue, source 'map')`, `closed`. Strings `shared.mapPicker.*`.
- Library: `leaflet` 1.9 (+ `@types/leaflet`). Its CSS is imported in the component scss (`@import 'leaflet/dist/leaflet.css'`) with `ViewEncapsulation.None`; no marker images are used (the pin is an ionicon, so the default-marker-icon asset problem doesn't apply). Leaflet runs outside the Angular zone; `moveend` re-enters it.
- Tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, `maxZoom: 19`. **OSM tile usage policy**: keep the attribution visible, no bulk download, no offline caching/prefetching, no heavy use; if traffic grows, switch to a tile provider/own tile server. No CSP restricts images today.
- Pin position -> name: `GeoApiService.reverse(lat, lng, precise=true)`, debounced 450 ms, latest wins; falls back to "lat, lng" when the lookup fails. A search pick keeps the picked place's own name until the map is moved. Unknown start (Europe fallback) needs the user to move the map before the checkmark enables.
- Device position: on open the picker always starts `GeolocationService.watchPosition` (high accuracy, may prompt), stopped in `ngOnDestroy`. Fixes draw an `L.circle` (accuracy) + `L.circleMarker` (dot), styled via class names `mp-me-accuracy` / `mp-me-dot` in the scss (a CSS rule is needed because Leaflet's SVG attributes cannot use `var()`); the blue is the local `--mp-me` (no blue token exists in the theme). The first fix centres the map only when there is no value and the user has not moved it (device beats bias); zoom 15 up to 500 m accuracy, else `fitBounds` of the accuracy circle. Programmatic moves are wrapped in `_programmatic` so they do not count as a user move; `_pinArmed` makes a device-centred pin resolve to a name even with no value/bias. The locate button (`.mp-locate`, an Angular button positioned above Leaflet's zoom bar and styled like it) centres on the known fix, or sets `locating` and centres on the first fix; after a watch error it restarts the watch. Errors reuse `shared.placeField.locate.*` and `openAppSettings()`, shown only while no fix is known. Accuracy > 100 m shows `shared.mapPicker.approximate`. Strings `shared.mapPicker.myLocation`, `.approximate`.
- Layout: map is `position: fixed; inset: 0` in its own stacking context under the panel's floating navbar; the bottom card and Leaflet's zoom/attribution use `--hau-safe-bottom`.
