import { ChangeDetectionStrategy, Component, ComponentRef, EventEmitter, Input, OnDestroy, Output, ViewChild, ViewContainerRef, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { locationOutline, settingsOutline, timeOutline } from 'ionicons/icons';
import { Capacitor } from '@capacitor/core';
import { GeolocationService, GeoFailReason } from '@hau/core/device/geolocation.service';
import { GeoBias, PlaceValue } from '@hau/core/geo/geo.model';
import { AutocompleteComponent } from '@hau/shared/component/autocomplete/autocomplete.component';
import { FormFieldComponent } from '@hau/shared/component/form-field/form-field.component';
import type { MapPickerComponent } from '@hau/shared/component/map-picker/map-picker.component';
import { QuickChip, QuickChipsComponent } from '@hau/shared/component/quick-chips/quick-chips.component';
import { PlaceSearch } from './place-search';

/**
 * Place input: type-ahead search over OpenStreetMap places (via our backend), free text as a fallback,
 * "use my current location" and "pick on map". Stateless about GPS: the host reads the device position
 * itself (it knows its own rules) and gets told through `locate`; `locating` / `hint` show its status.
 * Wraps its own `<app-form-field>` so the chips can sit under the box.
 */
@Component({
  selector: 'app-place-field',
  templateUrl: './place-field.component.html',
  styleUrls: ['./place-field.component.scss'],
  imports: [TranslocoPipe, IonIcon, FormFieldComponent, AutocompleteComponent, QuickChipsComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PlaceFieldComponent implements OnDestroy {
  private readonly _geo = inject(GeolocationService);
  private readonly _transloco = inject(TranslocoService);

  @Input() label = '';
  @Input() placeholder = '';
  @Input() value: PlaceValue | null = null;
  /** Where the user probably is (last place of the trip, device position): ranks suggestions and centres the map. */
  @Input() bias: GeoBias | null = null;
  /** Host status line (locating / unavailable); replaces the "pick a suggestion" hint. */
  @Input() statusHint = '';
  @Input() locating = false;
  /** Why the last explicit "use my current location" failed (explained under the field); the host clears it on retry. */
  @Input() locateReason: GeoFailReason | null = null;
  @Input() showLocate = true;
  /** Optional "Last place: …" shortcut chip (e.g. the trip's previous place); hidden when it equals the current value. */
  @Input() suggestion: PlaceValue | null = null;
  @Output() valueChange = new EventEmitter<PlaceValue | null>();
  @Output() locate = new EventEmitter<void>();

  @ViewChild('mapHost', { read: ViewContainerRef }) private readonly _mapHost?: ViewContainerRef;
  private _map: ComponentRef<MapPickerComponent> | null = null;
  readonly mapLoading = signal(false);
  readonly search = new PlaceSearch();

  constructor() {
    addIcons({ locationOutline, settingsOutline, timeOutline });
  }

  get name(): string {
    return this.value?.name ?? '';
  }

  get hasCoords(): boolean {
    return this.value?.lat != null && this.value?.lng != null;
  }

  /** Typed text that wasn't picked from the list: saved as a name only. */
  get showPickHint(): boolean {
    return !this.statusHint && !this.hasCoords && this.name.trim().length > 0 && this.value?.source === 'manual';
  }

  onText(q: string): void {
    this.search.query(q, this.bias);
    if (!q.trim()) {
      this.valueChange.emit(null);
      return;
    }
    this.valueChange.emit({ name: q, label: null, lat: null, lng: null, country_code: null, currency: null, source: 'manual' });
  }

  onPick(id: string | number | null): void {
    if (id == null) {
      this.search.clear();
      this.valueChange.emit(null);
      return;
    }
    const r = this.search.find(id);
    if (!r) return;
    this.search.clear();
    this.valueChange.emit({
      name: r.name,
      label: r.label,
      lat: r.lat,
      lng: r.lng,
      country_code: r.country_code ? r.country_code.toUpperCase() : null,
      currency: r.currency,
      source: 'search',
    });
  }

  get chips(): QuickChip[] {
    const chips: QuickChip[] = [];
    if (this.showLocate) chips.push({ id: 'locate', label: this._label('useMine'), icon: 'locate-outline', busy: this.locating });
    if (this.suggestion && !this._sameAsValue(this.suggestion)) {
      chips.push({ id: 'suggestion', label: this._transloco.translate('shared.placeField.lastPlace', { name: this.suggestion.name }), icon: 'time-outline' });
    }
    chips.push({ id: 'map', label: this._label('pickOnMap'), icon: 'map-outline', busy: this.mapLoading() });
    return chips;
  }

  onChip(id: string): void {
    if (id === 'locate') this.locate.emit();
    else if (id === 'suggestion') {
      if (this.suggestion) this.valueChange.emit({ ...this.suggestion });
    }
    else void this.openMap();
  }

  /** The map (and Leaflet with it) is a separate chunk: fetched on the first "Pick on map" only. */
  async openMap(): Promise<void> {
    if (this._map || this.mapLoading()) return;
    this.mapLoading.set(true);
    try {
      const { MapPickerComponent } = await import('@hau/shared/component/map-picker/map-picker.component');
      if (!this._mapHost) return;
      const ref = this._mapHost.createComponent(MapPickerComponent);
      ref.setInput('value', this.value);
      ref.setInput('bias', this.bias);
      ref.instance.confirmed.subscribe(p => {
        this._closeMap();
        this.valueChange.emit(p);
      });
      ref.instance.closed.subscribe(() => this._closeMap());
      this._map = ref;
    } finally {
      this.mapLoading.set(false);
    }
  }

  private _sameAsValue(p: PlaceValue): boolean {
    const v = this.value;
    return !!v && v.name.trim() === p.name.trim() && (v.lat ?? null) === (p.lat ?? null) && (v.lng ?? null) === (p.lng ?? null);
  }

  private _label(key: string): string {
    return this._transloco.translate('shared.placeField.' + key);
  }

  get isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  openSettings(): void {
    void this._geo.openAppSettings();
  }

  ngOnDestroy(): void {
    this._closeMap();
  }

  private _closeMap(): void {
    this._map?.destroy();
    this._map = null;
  }
}
