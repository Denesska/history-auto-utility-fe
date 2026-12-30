import { inject, Injectable, NgZone, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { filter, firstValueFrom, Subscription, take, timeout } from 'rxjs';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { AUTH_SESSION_PROVIDER } from '@hau/core/session/auth-session-provider';

interface PendingFileResult {
  name?: string;
  mimeType?: string;
  base64?: string;
  /** The native layer dropped a file over its size guard (5 MB). */
  tooLarge?: boolean;
  /** The native layer rejected it: not an .xlsx/.xls by name or signature. */
  invalid?: boolean;
}

/** Local native plugin (android `SharedFilePlugin.java`, ios `SharedFilePlugin.swift`) — no npm package. */
interface SharedFilePlugin {
  getPendingFile(): Promise<PendingFileResult>;
  addListener(event: 'sharedFile', cb: () => void): Promise<unknown>;
}
const SharedFile = registerPlugin<SharedFilePlugin>('SharedFile');

/** Where a shared MyBMW export is handled (kept here so core does not import the maintenance feature). */
const IMPORT_ROUTE = `${HAU_ROUTES.maintenance.fullPath}/import-bmw`;

/**
 * Receives a file shared INTO the app from the OS share sheet / "Open in" (today: the MyBMW
 * "Istoric încărcare" .xlsx). Native code copies it and exposes it through the local `SharedFile`
 * plugin; we pick it up at startup, on resume and on the `sharedFile` event, keep it in {@link pending}
 * and route to the import screen. Not logged in yet -> the auth guard bounces to login, and we
 * continue once the session exists. Native platforms only (call {@link init} there).
 */
@Injectable({ providedIn: 'root' })
export class SharedFileService {
  private readonly _router = inject(Router);
  private readonly _zone = inject(NgZone);
  private readonly _auth = inject(AUTH_SESSION_PROVIDER);

  /** The shared file waiting to be handled by the import screen; that screen clears it with {@link clear}. */
  readonly pending = signal<File | null>(null);

  /** Translation key of a native rejection (too large / not a spreadsheet); shown by the import screen. */
  readonly pendingError = signal<string | null>(null);

  private _afterLogin?: Subscription;

  init(): void {
    void SharedFile.addListener('sharedFile', () => this._zone.run(() => void this._pull()));
    void App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) this._zone.run(() => void this._pull());
    });
    void this._pull();
  }

  clear(): void {
    this.pending.set(null);
  }

  clearError(): void {
    this.pendingError.set(null);
  }

  private async _pull(): Promise<void> {
    let res: PendingFileResult;
    try {
      res = await SharedFile.getPendingFile();
    } catch {
      return; // plugin missing (old native build) — nothing to do
    }
    if (res.tooLarge || res.invalid) {
      this.pending.set(null);
      this.pendingError.set(
        res.tooLarge ? 'maintenance.bmwImport.errors.BMW_IMPORT_FILE_TOO_LARGE' : 'maintenance.bmwImport.share.invalidFile',
      );
      await this._open();
      return;
    }
    if (!res.base64 || !res.name) return;
    this.pending.set(toFile(res.base64, res.name, res.mimeType));
    await this._open();
  }

  private async _open(): Promise<void> {
    await this._router.navigateByUrl(IMPORT_ROUTE);
    if (this._router.url.startsWith(HAU_ROUTES.main.fullPath)) return;
    // Bounced to login: wait for the session, let login settle on /main, then go to the import screen.
    this._afterLogin?.unsubscribe();
    this._afterLogin = this._auth.isLoggedIn$.pipe(filter(Boolean), take(1)).subscribe(() => {
      void this._zone.run(async () => {
        if (!this._router.url.startsWith(HAU_ROUTES.main.fullPath)) {
          await firstValueFrom(
            this._router.events.pipe(
              filter(e => e instanceof NavigationEnd && e.urlAfterRedirects.startsWith(HAU_ROUTES.main.fullPath)),
              timeout({ first: 15000 }),
            ),
          ).catch(() => undefined);
        }
        if (this.pending() || this.pendingError()) await this._router.navigateByUrl(IMPORT_ROUTE);
      });
    });
  }
}

function toFile(base64: string, name: string, mimeType?: string): File {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, {
    type: mimeType || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
