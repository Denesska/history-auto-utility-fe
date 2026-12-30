import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';

/** Only the user preference fields needed by core currency and language sync. */
export interface UserPreferences {
  currency: string | null;
  language: string;
}

export interface UserPreferencesProvider {
  getSettings(): Observable<UserPreferences>;
  updateSettings(settings: Partial<UserPreferences>): Observable<UserPreferences>;
}

// SettingsService implements this contract and is bound in main.ts.
export const USER_PREFERENCES_PROVIDER = new InjectionToken<UserPreferencesProvider>('USER_PREFERENCES_PROVIDER');
