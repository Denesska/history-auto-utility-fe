import { Injectable, NgZone, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { AndroidSettings, IOSSettings, NativeSettings } from 'capacitor-native-settings';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Why a position could not be read. `denied-permanently` = native app permission is off (only the settings page can fix it). */
export type GeoFailReason = 'denied' | 'denied-permanently' | 'unavailable' | 'timeout' | 'unsupported';

export type GeoResult = ({ ok: true; accuracy?: number } & GeoPoint) | { ok: false; reason: GeoFailReason };

/** One position update from `watchPosition`. */
export interface GeoFix {
  lat: number;
  lng: number;
  accuracy: number | null; // metres
  altitude: number | null; // metres above sea level (GPS), null when unknown
  altitudeAccuracy: number | null;
  speed: number | null; // m/s, null when unknown
  heading: number | null; // degrees 0..360, null when unknown
  timestamp: number; // ms epoch
}

/**
 * Thin wrapper over `@capacitor/geolocation` (native on the apps, `navigator.geolocation` on web).
 * A coarse, cached fix is plenty for "which city / country am I in". It never throws: every failure resolves to
 * `{ ok: false, reason }` so callers can stay quiet (automatic paths) or explain it (the explicit button).
 */
@Injectable({ providedIn: 'root' })
export class GeolocationService {
  private readonly _zone = inject(NgZone);

  /**
   * One-shot position. Tolerant on purpose: a coarse (network / Wi-Fi) fix up to 10 minutes old is accepted and the
   * browser/OS gets 15 s, so it also works indoors.
   */
  async getPosition(): Promise<GeoResult> {
    const native = Capacitor.isNativePlatform();
    try {
      const fail = await this._ensurePermission(native);
      if (fail) return { ok: false, reason: fail };
      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 10 * 60 * 1000,
      });
      return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
    } catch (e) {
      return { ok: false, reason: this._reasonOf(e, native) };
    }
  }

  /**
   * Continuous updates (native + web). Resolves to an idempotent stop function. Never throws: permission problems and
   * watch errors go to `onError` (a watch error does not end the watch, the OS may still deliver later fixes).
   * Callbacks run inside the Angular zone.
   */
  async watchPosition(
    onFix: (f: GeoFix) => void,
    onError?: (reason: GeoFailReason) => void,
    opts?: { highAccuracy?: boolean; intervalMs?: number },
  ): Promise<() => void> {
    const native = Capacitor.isNativePlatform();
    const noop = () => undefined;
    let fail: GeoFailReason | null;
    try {
      fail = await this._ensurePermission(native);
    } catch (e) {
      fail = this._reasonOf(e, native);
    }
    if (fail) {
      const reason = fail;
      this._zone.run(() => onError?.(reason));
      return noop;
    }

    let stopped = false;
    let id: string | null = null;
    const clear = (watchId: string) => void Geolocation.clearWatch({ id: watchId }).catch(() => undefined);
    // Android: without network (airplane mode) Play Services' settings check fails and the plugin falls back to
    // the plain GPS provider, whose cold start needs a longer timeout. `interval` defaults to the timeout, so it is set.
    const interval = opts?.intervalMs ?? 30000;
    try {
      const watchId = await Geolocation.watchPosition(
        {
          enableHighAccuracy: opts?.highAccuracy ?? true,
          timeout: native ? 60000 : 30000,
          maximumAge: 0,
          enableLocationFallback: true,
          interval,
          minimumUpdateInterval: Math.min(interval, 5000),
        },
        (position, err) => {
          if (stopped) return;
          if (err || !position) {
            this._zone.run(() => onError?.(this._reasonOf(err, native)));
            return;
          }
          const c = position.coords;
          const fix: GeoFix = {
            lat: c.latitude,
            lng: c.longitude,
            accuracy: c.accuracy ?? null,
            altitude: c.altitude ?? null,
            altitudeAccuracy: c.altitudeAccuracy ?? null,
            speed: c.speed != null && c.speed >= 0 ? c.speed : null,
            heading: c.heading != null && c.heading >= 0 ? c.heading : null,
            timestamp: position.timestamp,
          };
          this._zone.run(() => onFix(fix));
        },
      );
      // stop() may have been called while the watch was still being registered.
      if (stopped) clear(watchId);
      else id = watchId;
    } catch (e) {
      stopped = true;
      this._zone.run(() => onError?.(this._reasonOf(e, native)));
      return noop;
    }
    return () => {
      if (stopped && id == null) return;
      stopped = true;
      if (id != null) {
        clear(id);
        id = null;
      }
    };
  }

  /** Back-compat for callers that only need a point (quiet paths). */
  async getCurrentPosition(): Promise<GeoPoint | null> {
    const r = await this.getPosition();
    return r.ok ? { lat: r.lat, lng: r.lng } : null;
  }

  /** Opens this app's page in the OS settings (native only; returns false on web or when it fails). */
  async openAppSettings(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    try {
      await NativeSettings.open({ optionAndroid: AndroidSettings.ApplicationDetails, optionIOS: IOSSettings.App });
      return true;
    } catch {
      return false;
    }
  }

  /** Checks (and, natively, requests) the location permission. Returns the failure reason, or null when a read may proceed. */
  private async _ensurePermission(native: boolean): Promise<GeoFailReason | null> {
    if (native) {
      let status = await Geolocation.checkPermissions();
      if (status.location === 'prompt' || status.location === 'prompt-with-rationale') {
        // Shows the OS prompt again whenever the OS still allows it.
        status = await Geolocation.requestPermissions({ permissions: ['location'] });
      }
      if (status.location === 'denied' && status.coarseLocation !== 'granted') return 'denied-permanently';
      return null;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unsupported';
    // A blocked site is never re-prompted by the browser, so don't bother asking.
    if ((await this._webPermission()) === 'denied') return 'denied';
    return null;
  }

  private async _webPermission(): Promise<PermissionState | null> {
    try {
      const s = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
      return s?.state ?? null;
    } catch {
      return null;
    }
  }

  private _reasonOf(e: unknown, native: boolean): GeoFailReason {
    const err = e as { code?: number | string; message?: string } | null;
    const code = err?.code;
    const msg = (err?.message ?? '').toLowerCase();
    if (typeof code === 'number') {
      // Browser GeolocationPositionError: 1 denied, 2 unavailable, 3 timeout.
      if (code === 1) return native ? 'denied-permanently' : 'denied';
      if (code === 3) return 'timeout';
      return 'unavailable';
    }
    // Plugin errors (OS-PLUG-GLOC-00NN): 3 permission denied, 7 / 9 location services off, 10 timeout.
    const n = typeof code === 'string' ? Number(code.slice(-4)) : NaN;
    if (n === 3 || msg.includes('permission')) return native ? 'denied-permanently' : 'denied';
    if (n === 10 || msg.includes('timeout') || msg.includes('in time')) return 'timeout';
    return 'unavailable';
  }
}
