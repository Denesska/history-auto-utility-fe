import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  NgZone,
  OnDestroy,
  signal,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { IonContent, IonIcon, IonSpinner, ToastController, ViewWillEnter, ViewWillLeave } from '@ionic/angular';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import * as L from 'leaflet';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  copyOutline,
  locateOutline,
  locationOutline,
  navigateOutline,
  settingsOutline,
  speedometerOutline,
  timeOutline,
  triangleOutline,
  wifiOutline,
} from 'ionicons/icons';
import { GeoFailReason, GeoFix, GeolocationService } from '@hau/core/device/geolocation.service';
import { GeoApiService } from '@hau/core/geo/geo-api.service';
import { HeaderActionsService } from '@hau/core/header-actions.service';
import { DropdownComponent, DropdownOption } from '@hau/shared/component/dropdown/dropdown.component';
import { intlLocale } from '@hau/shared/utils/locale.util';
import { TripMomentPanelComponent } from '../trip-moment-panel/trip-moment-panel.component';
import { Trip, TripMoment, TripMomentPayload } from '../trips.model';
import { TripsService } from '../trips.service';
import { isNetworkError, TripOutboxService } from '../trip-outbox.service';
import { isTripOngoing } from '../trips.util';

/** Above this the position is a Wi-Fi / network estimate (typical indoors) and the hint is shown. */
const POOR_ACCURACY_M = 100;
/** A fix this accurate (or better) may be used to derive the speed from two positions. */
const SPEED_DERIVE_MAX_ACCURACY_M = 50;
/** Terrain-elevation lookups: at most this often and only after moving this far. */
const ELEVATION_MIN_INTERVAL_MS = 30_000;
const ELEVATION_MIN_MOVE_M = 100;
/** Reverse geocoding: first lookup right away, then at most this often and only after moving this far. */
const PLACE_MIN_INTERVAL_MS = 30_000;
const PLACE_MIN_MOVE_M = 200;
/** Above this accuracy the map fits the accuracy circle instead of a street zoom. */
const CLOSE_ZOOM_MAX_ACCURACY_M = 500;

const COMPASS_KEYS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

/** Great-circle distance in metres. */
function distanceM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

interface ResolvedPlace {
  name: string;
  country_code: string | null;
}

/**
 * "Live" screen: real-time position, speed, altitude and heading, plus "Save moment" which snapshots the current
 * data into a trip memory pinned at the position (description and photos are added afterwards by editing it).
 * Root route `/main/trips/live` (optional `?tripId=`), personal context only. See `trips/FEATURE.md`.
 */
@Component({
  selector: 'app-trip-live',
  templateUrl: 'trip-live.component.html',
  styleUrls: ['./trip-live.component.scss'],
  // Leaflet builds its DOM at runtime, so its stylesheet (imported in the scss) must not be emulated-scoped.
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonContent, IonIcon, IonSpinner, TranslocoPipe, DropdownComponent, TripMomentPanelComponent],
})
export class TripLiveComponent implements AfterViewInit, OnDestroy, ViewWillEnter, ViewWillLeave {
  private readonly _zone = inject(NgZone);
  private readonly _route = inject(ActivatedRoute);
  private readonly _transloco = inject(TranslocoService);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _geo = inject(GeolocationService);
  private readonly _geoApi = inject(GeoApiService);
  private readonly _tripsService = inject(TripsService);
  private readonly _outbox = inject(TripOutboxService);
  private readonly _headerActions = inject(HeaderActionsService);

  @ViewChild('mapEl', { static: true }) private readonly _mapEl!: ElementRef<HTMLElement>;

  readonly isNative = Capacitor.isNativePlatform();

  // ── Position ──
  readonly fix = signal<GeoFix | null>(null);
  readonly geoError = signal<GeoFailReason | null>(null);
  /** km/h, from the fix or derived from the last two fixes; null = unknown. */
  readonly speedKmh = signal<number | null>(null);
  /** DEM estimate for the current position (used only while the fix has no GPS altitude). */
  readonly demAltitude = signal<number | null>(null);
  readonly place = signal<ResolvedPlace | null>(null);

  // ── Trips ──
  readonly tripsLoading = signal(true);
  /** The trips could not be read and there is no saved copy. */
  readonly tripsFailed = signal(false);
  readonly trips = signal<Trip[]>([]);
  readonly selectedTripId = signal<number | null>(null);
  /** The trip came from `?tripId=`: fixed, no dropdown. */
  readonly tripLocked = signal(false);

  // ── Saving ──
  readonly saving = signal(false);
  readonly saveFailed = signal(false);
  readonly detailTrip = signal<Trip | null>(null);
  readonly detailMoment = signal<TripMoment | null>(null);

  readonly selectedTrip = computed(() => this.trips().find(t => t.id === this.selectedTripId()) ?? null);
  readonly tripOptions = computed<DropdownOption[]>(() => this.trips().map(t => ({ value: t.id, label: t.name })));
  readonly waiting = computed(() => !this.fix() && !this.geoError());
  readonly canSave = computed(() => !!this.fix() && !!this.selectedTrip() && !this.saving());

  /** Altitude to show/save: GPS first, else the terrain estimate. */
  readonly altitude = computed<{ metres: number; estimated: boolean; accuracy: number | null } | null>(() => {
    const f = this.fix();
    if (f?.altitude != null) return { metres: f.altitude, estimated: false, accuracy: f.altitudeAccuracy };
    const dem = this.demAltitude();
    return dem != null ? { metres: dem, estimated: true, accuracy: null } : null;
  });

  private _map?: L.Map;
  private _meDot?: L.CircleMarker;
  private _meAccuracy?: L.Circle;
  private _mapShown = false;
  private _userMoved = false;
  private _programmatic = false;
  private _stopWatch?: () => void;
  private _active = false;
  private _destroyed = false;
  private _prevFix: GeoFix | null = null;
  private _wakeLock: WakeLockSentinel | null = null;
  private _elevationAt = 0;
  private _elevationPoint: { lat: number; lng: number } | null = null;
  private _placeAt = 0;
  private _placePoint: { lat: number; lng: number } | null = null;
  private _placeBusy = false;
  private readonly _onVisibility = (): void => {
    if (this._active && document.visibilityState === 'visible') void this._acquireAwake();
  };

  constructor() {
    addIcons({
      alertCircleOutline,
      copyOutline,
      locateOutline,
      locationOutline,
      navigateOutline,
      settingsOutline,
      speedometerOutline,
      timeOutline,
      triangleOutline,
      wifiOutline,
    });
  }

  ngAfterViewInit(): void {
    // Outside Angular: Leaflet's mouse/animation listeners must not trigger a change detection pass each.
    this._zone.runOutsideAngular(() => {
      const map = L.map(this._mapEl.nativeElement, { zoomControl: false, attributionControl: true }).setView([50, 10], 4);
      this._map = map;
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      }).addTo(map);
      L.control.zoom({ position: 'bottomright' }).addTo(map);
      map.on('movestart', () => {
        if (!this._programmatic) this._userMoved = true;
      });
    });
  }

  // IonicRouteStrategy caches routed pages — start / stop the watch and the wake lock with the Ionic hooks.
  ionViewWillEnter(): void {
    this._headerActions.setTitle(this._transloco.translate('trips.live.title'));
    this._active = true;
    document.addEventListener('visibilitychange', this._onVisibility);
    void this._acquireAwake();
    void this._startWatch();
    this._loadTrips();
    setTimeout(() => this._map?.invalidateSize(), 100);
  }

  ionViewWillLeave(): void {
    this._headerActions.clearTitle();
    this._stop();
  }

  ngOnDestroy(): void {
    this._destroyed = true;
    this._stop();
    this._map?.remove();
  }

  // ── Template helpers ──
  get speedText(): string {
    const v = this.speedKmh();
    return v == null ? '—' : Math.round(v).toLocaleString(intlLocale(), { maximumFractionDigits: 0 });
  }

  get altitudeText(): string {
    const a = this.altitude();
    return a ? Math.round(a.metres).toLocaleString(intlLocale(), { maximumFractionDigits: 0 }) : '—';
  }

  get altitudeAccuracyText(): string | null {
    const a = this.altitude();
    return a && a.accuracy != null ? String(Math.round(a.accuracy)) : null;
  }

  get headingText(): string | null {
    const h = this.fix()?.heading;
    if (h == null) return null;
    const key = COMPASS_KEYS[Math.round(((h % 360) + 360) % 360 / 45) % 8];
    return this._transloco.translate(`trips.live.compass.${key}`);
  }

  get headingDegrees(): number | null {
    const h = this.fix()?.heading;
    return h == null ? null : Math.round(h) % 360;
  }

  get coordsText(): string {
    const f = this.fix();
    return f ? `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}` : '';
  }

  get accuracyMetres(): number {
    return Math.round(this.fix()?.accuracy ?? 0);
  }

  get hasPoorAccuracy(): boolean {
    const a = this.fix()?.accuracy;
    return a != null && a > POOR_ACCURACY_M;
  }

  get updatedText(): string {
    const f = this.fix();
    return f ? new Date(f.timestamp).toLocaleTimeString(intlLocale()) : '';
  }

  // ── Actions ──
  retry(): void {
    this.geoError.set(null);
    this._stopWatch?.();
    this._stopWatch = undefined;
    void this._startWatch();
  }

  openSettings(): void {
    void this._geo.openAppSettings();
  }

  recentre(): void {
    const f = this.fix();
    if (!f) return;
    this._userMoved = false;
    this._centreOn(f, true);
  }

  async copyCoords(): Promise<void> {
    const text = this.coordsText;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('trips.live.copied'),
      duration: 1500,
      position: 'top',
    });
    void toast.present();
  }

  onTripChange(id: string | number | null): void {
    this.selectedTripId.set(id == null ? null : Number(id));
  }

  save(): void {
    const f = this.fix();
    const trip = this.selectedTrip();
    if (!f || !trip || this.saving()) return;
    const alt = this.altitude();
    const speed = this.speedKmh();
    const place = this.place();
    const altitude = alt ? Math.round(alt.metres) : null;
    const payload: TripMomentPayload = {
      happened_at: new Date().toISOString(),
      happened_time_known: true,
      text: null,
      latitude: f.lat,
      longitude: f.lng,
      location_name: place?.name.slice(0, 200) || null,
      country_code: place?.country_code ?? null,
      location_source: 'live',
      // The backend accepts -500..9000 m and 0..400 km/h: anything outside is a bad reading, not data.
      altitude_m: altitude != null && altitude >= -500 && altitude <= 9000 ? altitude : null,
      speed_kmh: speed != null && speed >= 0 ? Math.min(400, Math.round(speed)) : null,
    };
    this.saving.set(true);
    this.saveFailed.set(false);
    // Native: without signal the snapshot goes to the outbox under the same client_id.
    const clientId = this._outbox.newClientId();
    const scope = this._outbox.scope();
    const body = clientId ? { ...payload, client_id: clientId } : payload;
    this._outbox.firstTry(this._tripsService.addMoment(trip.id, body)).subscribe({
      next: moment => {
        this.saving.set(false);
        void this._afterSaved(moment);
      },
      error: async (err: unknown) => {
        const queued =
          !!clientId &&
          isNetworkError(err) &&
          (await this._outbox.queue({ clientId, scope, tripId: trip.id, kind: 'moment', payload, photos: [] }));
        this.saving.set(false);
        // Queued: the outbox says so itself, and there is no "Add details" (the memory is not on the server yet).
        if (queued) this._vibrate();
        else this.saveFailed.set(true);
      },
    });
  }

  /** "Add details" on the toast: edit the new memory in the existing panel, right on this page. */
  private _openDetails(moment: TripMoment): void {
    // The panel needs the full trip (expenses, positions) — the list entries are summaries.
    this._tripsService.getTrip(moment.trip_id).subscribe({
      next: trip => {
        this.detailTrip.set(trip);
        this.detailMoment.set(moment);
      },
    });
  }

  closeDetails(): void {
    this.detailMoment.set(null);
    this.detailTrip.set(null);
  }

  private async _afterSaved(moment: TripMoment): Promise<void> {
    this._vibrate();
    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('trips.live.saved'),
      duration: 6000,
      color: 'success',
      position: 'top',
      buttons: [
        {
          text: this._transloco.translate('trips.live.addDetails'),
          handler: () => this._openDetails(moment),
        },
      ],
    });
    void toast.present();
  }

  private _vibrate(): void {
    if (this.isNative) void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
  }

  // ── Trips ──
  private _loadTrips(): void {
    const tripId = Number(this._route.snapshot.queryParamMap.get('tripId'));
    this.tripsLoading.set(true);
    this.tripsFailed.set(false);
    if (Number.isInteger(tripId) && tripId > 0) {
      this.tripLocked.set(true);
      this._tripsService.getTrip(tripId).subscribe({
        next: trip => {
          this.trips.set([trip]);
          this.selectedTripId.set(trip.id);
          this.tripsLoading.set(false);
        },
        // Never opened on this phone: the saved list of trips may still have it.
        error: () => this._loadTripList(tripId),
      });
      return;
    }
    this.tripLocked.set(false);
    this._loadTripList(null);
  }

  /** One request for all trips, so the offline copy of it serves the selector. */
  private _loadTripList(lockedId: number | null): void {
    this._tripsService.getAllTrips().subscribe({
      next: all => {
        if (lockedId != null) {
          const locked = all.filter(t => t.id === lockedId);
          this.trips.set(locked);
          this.selectedTripId.set(locked[0]?.id ?? null);
          this.tripsLoading.set(false);
          return;
        }
        const unfinished = all.filter(t => !t.finished_at).sort((a, b) => b.start_date.localeCompare(a.start_date));
        const ongoing = unfinished.filter(t => isTripOngoing(t));
        // Ongoing trips first; the dropdown still offers every unfinished trip.
        const ordered = [...ongoing, ...unfinished.filter(t => !ongoing.includes(t))];
        this.trips.set(ordered);
        const keep = this.selectedTripId();
        if (keep != null && ordered.some(t => t.id === keep)) {
          // keep the user's earlier choice
        } else if (ongoing.length) this.selectedTripId.set(ongoing[0].id);
        else this.selectedTripId.set(ordered.length === 1 ? ordered[0].id : null);
        this.tripsLoading.set(false);
      },
      error: () => {
        this.trips.set([]);
        this.selectedTripId.set(null);
        this.tripsFailed.set(true);
        this.tripsLoading.set(false);
      },
    });
  }

  // ── Position watch ──
  private async _startWatch(): Promise<void> {
    if (this._stopWatch) return;
    const stop = await this._geo.watchPosition(
      f => this._onFix(f),
      reason => {
        // A late timeout/error after a good fix is noise; only report when nothing is known.
        if (this.fix()) return;
        // A first GPS fix without signal can take minutes: keep "searching" and start the watch over.
        if (reason === 'timeout' && this.isNative) return this._restartWatch();
        this.geoError.set(reason);
      },
      // The default interval equals the timeout: far too slow for a live speed.
      { highAccuracy: true, intervalMs: 1000 },
    );
    if (this._destroyed || !this._active) stop();
    else this._stopWatch = stop;
  }

  private _restartWatch(): void {
    if (!this._stopWatch) return;
    this._stopWatch();
    this._stopWatch = undefined;
    void this._startWatch();
  }

  private _stop(): void {
    this._active = false;
    this._stopWatch?.();
    this._stopWatch = undefined;
    document.removeEventListener('visibilitychange', this._onVisibility);
    void this._releaseAwake();
  }

  private _onFix(f: GeoFix): void {
    this.geoError.set(null);
    this.speedKmh.set(this._speedOf(f));
    this._prevFix = f;
    this.fix.set(f);
    if (f.altitude != null) this.demAltitude.set(null);
    this._drawMe(f);
    this._maybeElevation(f);
    this._maybePlace(f);
  }

  /** Device speed when present, else derived from the last two precise fixes, else unknown. */
  private _speedOf(f: GeoFix): number | null {
    if (f.speed != null) return f.speed * 3.6;
    const p = this._prevFix;
    if (!p || p.accuracy == null || f.accuracy == null) return null;
    if (p.accuracy > SPEED_DERIVE_MAX_ACCURACY_M || f.accuracy > SPEED_DERIVE_MAX_ACCURACY_M) return null;
    const dt = (f.timestamp - p.timestamp) / 1000;
    if (dt < 1) return this.speedKmh();
    return (distanceM(p.lat, p.lng, f.lat, f.lng) / dt) * 3.6;
  }

  /** Terrain estimate while the fix has no GPS altitude: at most every 30 s and only after moving > 100 m. */
  private _maybeElevation(f: GeoFix): void {
    if (f.altitude != null) return;
    const now = Date.now();
    if (now - this._elevationAt < ELEVATION_MIN_INTERVAL_MS) return;
    const last = this._elevationPoint;
    if (last && distanceM(last.lat, last.lng, f.lat, f.lng) <= ELEVATION_MIN_MOVE_M) return;
    this._elevationAt = now;
    this._elevationPoint = { lat: f.lat, lng: f.lng };
    this._geoApi.elevation(f.lat, f.lng).subscribe({
      next: r => {
        if (r.elevation_m == null) this._elevationPoint = null;
        this.demAltitude.set(r.elevation_m);
      },
      error: () => (this._elevationPoint = null),
    });
  }

  /** Place name: first lookup right away, then every 30 s at the earliest and after moving > 200 m. */
  private _maybePlace(f: GeoFix): void {
    if (this._placeBusy) return;
    const now = Date.now();
    const last = this._placePoint;
    if (last && (now - this._placeAt < PLACE_MIN_INTERVAL_MS || distanceM(last.lat, last.lng, f.lat, f.lng) <= PLACE_MIN_MOVE_M)) return;
    this._placeAt = now;
    this._placePoint = { lat: f.lat, lng: f.lng };
    this._placeBusy = true;
    this._geoApi.reverse(f.lat, f.lng, true).subscribe({
      next: g => {
        this._placeBusy = false;
        const name = g.name || g.location_name || '';
        this.place.set(name ? { name, country_code: g.country_code ? g.country_code.toUpperCase() : null } : null);
      },
      error: () => {
        this._placeBusy = false;
        this._placePoint = null;
      },
    });
  }

  // ── Map ──
  /** Blue dot + translucent accuracy circle (same look as the map picker's), following the position. */
  private _drawMe(f: GeoFix): void {
    const map = this._map;
    if (!map) return;
    const ll: L.LatLngTuple = [f.lat, f.lng];
    const first = !this._mapShown;
    this._mapShown = true;
    this._zone.runOutsideAngular(() => {
      if (!this._meDot || !this._meAccuracy) {
        this._meAccuracy = L.circle(ll, { radius: f.accuracy ?? 0, interactive: false, className: 'tlv-me-accuracy' }).addTo(map);
        this._meDot = L.circleMarker(ll, { radius: 8, interactive: false, className: 'tlv-me-dot' }).addTo(map);
      } else {
        this._meAccuracy.setLatLng(ll).setRadius(f.accuracy ?? 0);
        this._meDot.setLatLng(ll);
      }
    });
    if (first) {
      // The map block only appears with the first fix: measure it again, then centre.
      setTimeout(() => {
        map.invalidateSize();
        this._centreOn(f, true);
      }, 0);
    } else if (!this._userMoved) {
      this._centreOn(f, false);
    }
  }

  private _centreOn(f: GeoFix, fit: boolean): void {
    const map = this._map;
    if (!map) return;
    this._programmatic = true;
    try {
      if (fit && f.accuracy != null && f.accuracy > CLOSE_ZOOM_MAX_ACCURACY_M && this._meAccuracy) {
        map.fitBounds(this._meAccuracy.getBounds(), { animate: false });
      } else if (fit) {
        map.setView([f.lat, f.lng], 16, { animate: false });
      } else {
        map.panTo([f.lat, f.lng], { animate: false });
      }
    } finally {
      this._programmatic = false;
    }
  }

  // ── Keep the screen awake ──
  private async _acquireAwake(): Promise<void> {
    try {
      if (this.isNative) {
        await KeepAwake.keepAwake();
      } else if (!this._wakeLock || this._wakeLock.released) {
        this._wakeLock = (await navigator.wakeLock?.request('screen')) ?? null;
      }
    } catch {
      // Unsupported / refused (e.g. battery saver): the screen simply may dim.
    }
  }

  private async _releaseAwake(): Promise<void> {
    try {
      if (this.isNative) await KeepAwake.allowSleep();
      await this._wakeLock?.release();
    } catch {
      // nothing to release
    }
    this._wakeLock = null;
  }
}
