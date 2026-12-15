# Map picker (`<app-map-picker>`)

## Functionality

A full-screen map for choosing a place:

- The map opens on the current place, else around the last known place / the device position, else on Europe.
- A pin stays fixed in the centre; the user moves the map under it. A card at the bottom shows the name of the spot under the pin (looked up a moment after the map stops moving).
- A search box at the top jumps the map to a searched place.
- The checkmark in the top bar confirms (the place is saved with the pin's exact coordinates); the cross closes without changing anything.
- The map is OpenStreetMap, with its "(c) OpenStreetMap contributors" credit always visible.

## Implementation

- The panel header (title + close/confirm buttons) floats over the map tiles, so `map-picker.component.scss` gives it a mostly opaque surface bar with blur and filled round buttons (theme tokens, readable in light and dark). Bottom card/search already use `--hau-surface`.

- Code: `shared/component/map-picker/`. Opened by `<app-place-field>` through a lazy `import()` + `createComponent` (Leaflet is its own chunk, loaded on the first open), inside an `<app-fullscreen-panel>` (close in `fspStart`, checkmark in `fspEnd`). Inputs `value`, `bias`; outputs `confirmed(PlaceValue, source 'map')`, `closed`. Strings `shared.mapPicker.*`.
- Library: `leaflet` 1.9 (+ `@types/leaflet`). Its CSS is imported in the component scss (`@import 'leaflet/dist/leaflet.css'`) with `ViewEncapsulation.None`; no marker images are used (the pin is an ionicon, so the default-marker-icon asset problem doesn't apply). Leaflet runs outside the Angular zone; `moveend` re-enters it.
- Tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, `maxZoom: 19`. **OSM tile usage policy**: keep the attribution visible, no bulk download, no offline caching/prefetching, no heavy use; if traffic grows, switch to a tile provider/own tile server. No CSP restricts images today.
- Pin position -> name: `GeoApiService.reverse(lat, lng, precise=true)`, debounced 450 ms, latest wins; falls back to "lat, lng" when the lookup fails. A search pick keeps the picked place's own name until the map is moved. Unknown start (Europe fallback) needs the user to move the map before the checkmark enables. With no value and no bias it asks the device position (may prompt) and recentres unless the user already moved the map.
- Layout: map is `position: fixed; inset: 0` in its own stacking context under the panel's floating navbar; the bottom card and Leaflet's zoom/attribution use `--hau-safe-bottom`.
