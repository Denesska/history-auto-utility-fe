import { InjectionToken } from '@angular/core';
import { Capacitor } from '@capacitor/core';

/** The saved copy exists only in the native app; specs turn it on by providing `true`. */
export const OFFLINE_CACHE_ENABLED = new InjectionToken<boolean>('OFFLINE_CACHE_ENABLED', {
  providedIn: 'root',
  factory: () => Capacitor.isNativePlatform(),
});
