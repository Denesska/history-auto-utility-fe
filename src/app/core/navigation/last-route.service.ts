import { inject, Injectable } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';

const STORAGE_KEY = 'hau.lastRoute';
export const LAST_ROUTE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface SavedRoute {
  url: string;
  at: number;
  user: string;
}

/**
 * Remembers the last page of the app, so a native cold start can reopen it
 * (see core/navigation/FEATURE.md). Only the path is kept: query parameters and
 * fragments are often one-time (tokens, `?create=1`, launch payloads).
 */
@Injectable({ providedIn: 'root' })
export class LastRouteService {
  private readonly router = inject(Router);
  private userKey: (() => string | null) | null = null;

  /** Starts recording. `userKey` identifies the signed-in user, or null when nobody is. */
  start(userKey: () => string | null): void {
    if (this.userKey) return;
    this.userKey = userKey;
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) this.record(event.urlAfterRedirects);
    });
    // The age is counted from when the app was left, not from when the page was opened.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') this.record(this.router.url);
    });
  }

  record(rawUrl: string): void {
    const url = rawUrl.split(/[?#]/)[0];
    const user = this.userKey?.();
    if (!user || !this.isRestorable(url)) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ url, at: Date.now(), user } satisfies SavedRoute));
    } catch {
      // Best-effort: the next launch opens the default page.
    }
  }

  /** The page to reopen for this user, or null. */
  read(user: string | null): string | null {
    try {
      const saved: SavedRoute | null = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (!saved || !user || saved.user !== user) return null;
      const age = Date.now() - saved.at;
      return age >= 0 && age < LAST_ROUTE_MAX_AGE_MS && this.isRestorable(saved.url) ? saved.url : null;
    } catch {
      return null;
    }
  }

  clear(): void {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Best-effort.
    }
  }

  /** Only app pages; never the BMW import (needs the launch file) or the admin pages (need the server to open). */
  private isRestorable(url: unknown): boolean {
    return typeof url === 'string' && url.startsWith('/main/') && !url.includes('/import') && !url.startsWith('/main/admin');
  }
}
