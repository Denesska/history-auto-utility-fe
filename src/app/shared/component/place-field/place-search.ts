import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, of, Subject, switchMap, tap } from 'rxjs';
import { GeoApiService } from '@hau/core/geo/geo-api.service';
import { GeoBias, GeoSearchResult } from '@hau/core/geo/geo.model';
import { DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';

export const PLACE_SEARCH_MIN_CHARS = 2;
const DEBOUNCE_MS = 350;

/** Ionicon for a search hit, picked from its OSM kind (fuel / hotel / restaurant / city / generic). */
export function placeKindIcon(kind: string | null | undefined): string {
  const k = (kind ?? '').toLowerCase();
  if (/fuel|gas|charging|petrol/.test(k)) return 'flame-outline';
  if (/hotel|motel|hostel|guest|apartment|camp|resort|lodg/.test(k)) return 'bed-outline';
  if (/restaurant|cafe|fast_food|food|bar|pub|bakery/.test(k)) return 'restaurant-outline';
  if (/city|town|village|hamlet|suburb|municipality|county|state|country|district|locality/.test(k)) return 'business-outline';
  return 'location-outline';
}

/** Secondary line of a suggestion: the backend label minus the name it already starts with. */
function subLine(r: GeoSearchResult): string {
  const label = (r.label ?? '').trim();
  if (label && label !== r.name) {
    return label.startsWith(r.name + ',') ? label.slice(r.name.length + 1).trim() : label;
  }
  return [r.city && r.city !== r.name ? r.city : null, r.country].filter(Boolean).join(', ');
}

/**
 * Debounced (350 ms), min-2-chars, latest-wins place search shared by the place field and the map picker.
 * Call from an injection context; `query()` feeds it, `results` / `loading` drive the autocomplete.
 */
export class PlaceSearch {
  private readonly _api = inject(GeoApiService);
  private readonly _query$ = new Subject<string>();
  private _bias: GeoBias | null = null;

  readonly results = signal<GeoSearchResult[]>([]);
  readonly loading = signal(false);

  constructor() {
    this._query$
      .pipe(
        debounceTime(DEBOUNCE_MS),
        tap(q => this.loading.set(q.length >= PLACE_SEARCH_MIN_CHARS)),
        // switchMap cancels the in-flight request of an older query.
        switchMap(q => (q.length >= PLACE_SEARCH_MIN_CHARS ? this._api.search(q, this._bias) : of([] as GeoSearchResult[]))),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(list => {
        this.results.set(list);
        this.loading.set(false);
      });
  }

  query(q: string, bias: GeoBias | null): void {
    this._bias = bias;
    const t = q.trim();
    if (t.length < PLACE_SEARCH_MIN_CHARS) {
      // No wait for the debounce: stale suggestions must go as soon as the text is too short.
      this.results.set([]);
      this.loading.set(false);
    }
    this._query$.next(t);
  }

  clear(): void {
    this.results.set([]);
    this.loading.set(false);
  }

  options(): DropdownOption[] {
    return this.results().map(r => ({ value: r.id, label: r.name, sub: subLine(r), icon: placeKindIcon(r.kind) }));
  }

  find(id: string | number): GeoSearchResult | undefined {
    return this.results().find(r => r.id === id);
  }
}
