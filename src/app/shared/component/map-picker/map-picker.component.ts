import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  NgZone,
  OnDestroy,
  Output,
  signal,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { IonIcon, IonSpinner } from '@ionic/angular';
import * as L from 'leaflet';
import { addIcons } from 'ionicons';
import { checkmarkOutline, closeOutline, locationSharp } from 'ionicons/icons';
import { Subscription } from 'rxjs';
import { GeolocationService } from '@hau/core/device/geolocation.service';
import { GeoApiService } from '@hau/core/geo/geo-api.service';
import { GeoBias, PlaceValue } from '@hau/core/geo/geo.model';
import { AutocompleteComponent } from '@hau/shared/component/autocomplete/autocomplete.component';
import { FullscreenPanelComponent } from '@hau/shared/component/fullscreen-panel/fullscreen-panel.component';
import { PlaceSearch } from '@hau/shared/component/place-field/place-search';

const EUROPE: L.LatLngTuple = [50, 10];
const REVERSE_DEBOUNCE_MS = 450;

/** What the bottom card shows / what Confirm returns for the pin's current position. */
interface Resolved {
  lat: number;
  lng: number;
  name: string;
  label: string | null;
  country_code: string | null;
  currency: string | null;
}

/**
 * Full-screen map to place a pin on: the map moves under a fixed centre pin, the bottom card shows the reverse-geocoded
 * name, the checkmark confirms. Tiles are OpenStreetMap's standard tile server (attribution is shown; no bulk / offline use).
 */
@Component({
  selector: 'app-map-picker',
  templateUrl: './map-picker.component.html',
  styleUrls: ['./map-picker.component.scss'],
  // Leaflet builds its DOM at runtime, so its stylesheet (imported in the scss) must not be emulated-scoped.
  encapsulation: ViewEncapsulation.None,
  imports: [TranslocoPipe, IonIcon, IonSpinner, FullscreenPanelComponent, AutocompleteComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MapPickerComponent implements AfterViewInit, OnDestroy {
  private readonly _zone = inject(NgZone);
  private readonly _geoApi = inject(GeoApiService);
  private readonly _device = inject(GeolocationService);
  private readonly _destroyRef = inject(DestroyRef);

  /** Current place: the map opens on it when it has coordinates. */
  @Input() value: PlaceValue | null = null;
  @Input() bias: GeoBias | null = null;
  @Output() readonly confirmed = new EventEmitter<PlaceValue>();
  @Output() readonly closed = new EventEmitter<void>();

  @ViewChild('mapEl', { static: true }) private readonly _mapEl!: ElementRef<HTMLElement>;

  readonly search = new PlaceSearch();
  readonly resolving = signal(false);
  readonly resolved = signal<Resolved | null>(null);
  readonly searchText = signal('');

  private _map?: L.Map;
  private _timer: ReturnType<typeof setTimeout> | undefined;
  private _sub?: Subscription;
  private _userMoved = false;

  constructor() {
    addIcons({ checkmarkOutline, closeOutline, locationSharp });
  }

  ngAfterViewInit(): void {
    const start = this._start();
    // Outside Angular: Leaflet's mouse/animation listeners must not trigger a change detection pass each.
    this._zone.runOutsideAngular(() => {
      const map = L.map(this._mapEl.nativeElement, { zoomControl: false, attributionControl: true }).setView(
        start.center,
        start.zoom,
      );
      this._map = map;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      }).addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('movestart', () => (this._userMoved = true));
      map.on('moveend', () => this._zone.run(() => this._onMoved()));
    });
    // The panel slides in: measure again once it has settled.
    setTimeout(() => this._map?.invalidateSize(), 350);

    const v = this.value;
    if (v && v.lat != null && v.lng != null) {
      this.resolved.set({ lat: v.lat, lng: v.lng, name: v.name, label: v.label, country_code: v.country_code, currency: v.currency });
    } else if (!this.bias) {
      // Nothing known yet: try the device (may prompt) and follow it unless the user already moved the map.
      void this._device.getCurrentPosition().then(pos => {
        if (pos && this._map && !this._userMoved) this._map.setView([pos.lat, pos.lng], 15, { animate: false });
      });
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this._timer);
    this._sub?.unsubscribe();
    this._map?.remove();
  }

  get canConfirm(): boolean {
    return !!this.resolved() && !this.resolving();
  }

  onSearchText(q: string): void {
    this.searchText.set(q);
    this.search.query(q, this._currentBias());
  }

  onSearchPick(id: string | number | null): void {
    if (id == null) {
      this.search.clear();
      return;
    }
    const r = this.search.find(id);
    if (!r || !this._map) return;
    this.search.clear();
    this.searchText.set(r.name);
    // Keep the picked place's own name; moving the map afterwards resolves the new pin position instead.
    this.resolved.set({
      lat: r.lat,
      lng: r.lng,
      name: r.name,
      label: r.label,
      country_code: r.country_code ? r.country_code.toUpperCase() : null,
      currency: r.currency,
    });
    this._userMoved = true;
    this._map.setView([r.lat, r.lng], 17, { animate: false });
  }

  confirm(): void {
    const r = this.resolved();
    if (!r || this.resolving()) return;
    this.confirmed.emit({
      name: r.name,
      label: r.label,
      lat: r.lat,
      lng: r.lng,
      country_code: r.country_code,
      currency: r.currency,
      source: 'map',
    });
  }

  private _start(): { center: L.LatLngTuple; zoom: number } {
    const v = this.value;
    if (v && v.lat != null && v.lng != null) return { center: [v.lat, v.lng], zoom: 16 };
    if (this.bias) return { center: [this.bias.lat, this.bias.lng], zoom: 13 };
    return { center: EUROPE, zoom: 4 };
  }

  private _currentBias(): GeoBias | null {
    const c = this._map?.getCenter();
    return this._userMoved && c ? { lat: c.lat, lng: c.lng } : this.bias;
  }

  /** After every map move: resolve the pin's position to a name (debounced, latest wins). */
  private _onMoved(): void {
    const map = this._map;
    if (!map) return;
    const c = map.getCenter();
    const cur = this.resolved();
    // Already resolved for (almost exactly) this point, e.g. a search pick or the initial value.
    if (cur && Math.abs(cur.lat - c.lat) < 1e-6 && Math.abs(cur.lng - c.lng) < 1e-6) return;
    // The initial view of an unknown place (Europe, or a bias) is not a choice yet: wait for the user to move the map.
    if (!this._userMoved && !cur && !this.bias) return;
    clearTimeout(this._timer);
    this._sub?.unsubscribe();
    this.resolving.set(true);
    this._timer = setTimeout(() => {
      this._sub = this._geoApi
        .reverse(c.lat, c.lng, true)
        .pipe(takeUntilDestroyed(this._destroyRef))
        .subscribe({
          next: g => {
            const name = g.name || g.location_name || '';
            this.resolved.set({
              lat: c.lat,
              lng: c.lng,
              name: name || `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`,
              label: g.label ?? g.location_name ?? null,
              country_code: g.country_code ? g.country_code.toUpperCase() : null,
              currency: g.currency,
            });
            this.resolving.set(false);
          },
          error: () => {
            this.resolved.set({
              lat: c.lat,
              lng: c.lng,
              name: `${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`,
              label: null,
              country_code: null,
              currency: null,
            });
            this.resolving.set(false);
          },
        });
    }, REVERSE_DEBOUNCE_MS);
  }
}
