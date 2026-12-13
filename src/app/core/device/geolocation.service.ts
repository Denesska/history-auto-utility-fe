import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { AndroidSettings, IOSSettings, NativeSettings } from 'capacitor-native-settings';

export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Why a position could not be read. `denied-permanently` = native app permission is off (only the settings page can fix it). */
export type GeoFailReason = 'denied' | 'denied-permanently' | 'unavailable' | 'timeout' | 'unsupported';

export type GeoResult = ({ ok: true } & GeoPoint) | { ok: false; reason: GeoFailReason };

/**
 * Thin wrapper over `@capacitor/geolocation` (native on the apps, `navigator.geolocation` on web).
 * A coarse, cached fix is plenty for "which city / country am I in". It never throws: every failure resolves to
 * `{ ok: false, reason }` so callers can stay quiet (automatic paths) or explain it (the explicit button).
 */
@Injectable({ providedIn: 'root' })
export class GeolocationService {
  async getPosition(): Promise<GeoResult> {
    const native = Capacitor.isNativePlatform();
    try {
      if (native) {
        let status = await Geolocation.checkPermissions();
        if (status.location === 'prompt' || status.location === 'prompt-with-rationale') {
          // Shows the OS prompt again whenever the OS still allows it.
          status = await Geolocation.requestPermissions({ permissions: ['location'] });
        }
        if (status.location === 'denied' && status.coarseLocation !== 'granted') {
          return { ok: false, reason: 'denied-permanently' };
        }
      } else {
        if (typeof navigator === 'undefined' || !navigator.geolocation) return { ok: false, reason: 'unsupported' };
        // A blocked site is never re-prompted by the browser, so don't bother asking.
        if ((await this._webPermission()) === 'denied') return { ok: false, reason: 'denied' };
      }

      const pos = await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 5 * 60 * 1000,
      });
      return { ok: true, lat: pos.coords.latitude, lng: pos.coords.longitude };
    } catch (e) {
      return { ok: false, reason: this._reasonOf(e, native) };
    }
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
