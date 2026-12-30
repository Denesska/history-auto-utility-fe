import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { UserPreferencesProvider } from '@hau/core/user-preferences-provider';

export interface UserSettings {
    language: string;
    theme: string | null;
    /** ISO 4217 code, or null = Automatic (detect by location). */
    currency: string | null;
    view_mode: string;
    expiry_reminders_enabled: boolean;
    expiry_reminder_days: number[];
    maintenance_reminders_enabled: boolean;
    /** Trips diary & story layer (memories, ratings, photos, Jurnal story). Default true. */
    trip_diary_enabled: boolean;
}

export type UpdateUserSettings = Partial<UserSettings>;

@Injectable({ providedIn: 'root' })
export class SettingsService implements UserPreferencesProvider {
    private readonly API_URL = `${environment.apiUrl}/user-settings`;

    constructor(private readonly http: HttpClient) {}

    getSettings(): Observable<UserSettings> {
        return this.http.get<UserSettings>(this.API_URL);
    }

    updateSettings(settings: UpdateUserSettings): Observable<UserSettings> {
        return this.http.put<UserSettings>(this.API_URL, settings);
    }
}
