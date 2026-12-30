import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, effect, inject, Injectable, untracked } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, Observable, Subject, throwError, throwIfEmpty, timeout, TimeoutError } from 'rxjs';
import { AUTH_TOKEN_PROVIDER } from '@hau/core/auth-token-provider';
import { OfflineScope, offlineScope, scopeKey } from '@hau/core/offline/offline-scope';
import { OfflineStore } from '@hau/core/offline/offline-store.service';
import { OutboxItem, OutboxPhoto, OutboxStore } from '@hau/core/offline/outbox.store';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { R2UploadError, UploadContextType, UploadService } from '@hau/core/upload/upload.service';
import { DuplicateExpensePromptService } from '@hau/shared/services/duplicate-expense-prompt.service';
import { randomUuid } from '@hau/shared/utils/uuid.util';
import { TripExpensePayload, TripMomentPayload } from './trips.model';
import { TripsService } from './trips.service';

/** A create with no answer after this long goes to the outbox. */
export const FIRST_TRY_MS = 15_000;
export const RETRY_MIN_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;
/** The sender's own limits, so one hanging request cannot stop the queue for good. */
const SEND_TIMEOUT_MS = 60_000;
const PUT_TIMEOUT_MS = 120_000;
const GEOCODE_TIMEOUT_MS = 5000;

const UPLOAD_CONTEXT: Record<OutboxItem['kind'], UploadContextType> = { expense: 'trip_expense', moment: 'trip_moment' };

/** The request completed without a response (a switched-off feature): nothing was saved. */
export class NotSentError extends Error {}

/** The request never got an answer, or the server could not handle it just now. */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof HttpErrorResponse || err instanceof R2UploadError) {
    return err.status === 0 || err.status >= 500 || err.status === 408 || err.status === 429;
  }
  if (err instanceof TimeoutError || err instanceof TypeError) return true;
  const name = (err as { name?: string } | null)?.name;
  return name === 'TimeoutError' || name === 'AbortError';
}

/** A photo still to upload: the picked file, plus its id when the file itself already got through. */
export interface UnsentPhoto {
  file: File;
  fileId?: number;
}

export interface UnsentCreate {
  clientId: string;
  /** Taken before the first try: a session that ends during it still owns the item. */
  scope: OfflineScope | null;
  tripId: number;
  kind: OutboxItem['kind'];
  payload: TripExpensePayload | TripMomentPayload;
  photos: UnsentPhoto[];
  /** Set when only the photos are left. */
  serverId?: number;
  resolution?: object;
}

/**
 * Sends what was saved on the phone without signal (native only). One item at a time, oldest first,
 * only the current user's and context's. See core/offline/FEATURE.md.
 */
@Injectable({ providedIn: 'root' })
export class TripOutboxService {
  private readonly _store = inject(OutboxStore);
  private readonly _responses = inject(OfflineStore);
  private readonly _trips = inject(TripsService);
  private readonly _upload = inject(UploadService);
  private readonly _tokens = inject(AUTH_TOKEN_PROVIDER, { optional: true });
  private readonly _session = inject(SessionContextService);
  private readonly _toastCtrl = inject(ToastController);
  private readonly _transloco = inject(TranslocoService);
  private readonly _duplicatePrompt = inject(DuplicateExpensePromptService);

  readonly enabled = this._store.enabled;

  private readonly _sent$ = new Subject<number>();
  /** Something reached the server: the id of its trip. */
  readonly sent$ = this._sent$.asObservable();

  private _destroyed = false;
  private _running: Promise<void> | null = null;
  private _again = false;
  private _delay = RETRY_MIN_MS;
  private _timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    if (!this.enabled) return;
    const kickNow = () => {
      this._delay = RETRY_MIN_MS;
      void this.kick();
    };
    const visible = () => {
      if (document.visibilityState === 'visible') kickNow();
    };
    window.addEventListener('online', kickNow);
    document.addEventListener('visibilitychange', visible);
    inject(DestroyRef).onDestroy(() => {
      this._destroyed = true;
      clearTimeout(this._timer);
      window.removeEventListener('online', kickNow);
      document.removeEventListener('visibilitychange', visible);
      this._sent$.complete();
    });
    // App start and login: once it is known whose items may go.
    effect(() => {
      if (this._session.context()) untracked(kickNow);
    });
  }

  /** The id sent with a create, fixed for one form; none on the web. */
  newClientId(): string | undefined {
    return this.enabled ? randomUuid() : undefined;
  }

  scope(): OfflineScope | null {
    return offlineScope(this._tokens, this._session);
  }

  /** The current user's and context's items. */
  mine(): OutboxItem[] {
    const scope = this.scope();
    if (!scope) return [];
    return this._store.items().filter(i => i.userId === scope.userId && i.context === scope.context);
  }

  /** The first, direct attempt of a create: on native it gives up quickly and never passes for a success when empty. */
  firstTry<T>(request$: Observable<T>): Observable<T> {
    if (!this.enabled) return request$;
    if (!navigator.onLine) return throwError(() => new HttpErrorResponse({ status: 0 }));
    return request$.pipe(
      throwIfEmpty(() => new NotSentError()),
      timeout(FIRST_TRY_MS),
    );
  }

  /** `true` once it is safely stored (and the user was told); `false`: show the normal save error. */
  async queue(create: UnsentCreate): Promise<boolean> {
    if (!this.enabled || !create.scope) return false;
    const context = UPLOAD_CONTEXT[create.kind];
    let photos: OutboxPhoto[];
    try {
      photos = await Promise.all(
        create.photos.map(async ({ file, fileId }) => {
          const ready = fileId === undefined ? await this._upload.prepare(file, context) : file;
          return { id: randomUuid(), blob: ready, name: ready.name, type: ready.type, fileId };
        }),
      );
    } catch {
      return false;
    }
    const stored = await this._store.add({
      clientId: create.clientId,
      userId: create.scope.userId,
      context: create.scope.context,
      tripId: create.tripId,
      kind: create.kind,
      payload: { ...create.payload },
      resolution: create.resolution && { ...create.resolution },
      photos,
      createdAt: Date.now(),
      state: 'pending',
      serverId: create.serverId,
    });
    if (!stored) return false;

    const toast = await this._toastCtrl.create({
      message: this._transloco.translate('offline.outbox.saved'),
      duration: 3500,
      position: 'top',
    });
    void toast.present();
    void this.kick();
    return true;
  }

  /** "Try now": also gives a refused item another chance, with the user's answer if one was asked. */
  async retry(clientId: string, resolution?: object): Promise<void> {
    const item = this._store.items().find(i => i.clientId === clientId);
    if (!item) return;
    await this._store.update({
      ...item,
      state: 'pending',
      errorCode: undefined,
      errorStatus: undefined,
      duplicate: undefined,
      resolution: resolution ? { ...resolution } : item.resolution,
    });
    this._delay = RETRY_MIN_MS;
    await this.kick();
  }

  async discard(clientId: string): Promise<void> {
    await this._store.remove(clientId);
  }

  /** Never two runs at once: a call during one makes it take another look at the end. */
  kick(): Promise<void> {
    if (!this.enabled || this._destroyed) return Promise.resolve();
    if (this._running) {
      this._again = true;
      return this._running;
    }
    this._running = this._run().finally(() => (this._running = null));
    return this._running;
  }

  private async _run(): Promise<void> {
    clearTimeout(this._timer);
    await this._store.load();
    let stop = false;
    do {
      this._again = false;
      for (const { clientId } of this.mine()) {
        if (this._destroyed) return;
        // Read again: an item may have been deleted, or the session may have changed, meanwhile.
        const item = this.mine().find(i => i.clientId === clientId);
        if (!item || item.state !== 'pending') continue;
        if (!navigator.onLine || (await this._send(item)) === 'stop') {
          stop = true;
          break;
        }
      }
    } while (this._again && !stop && !this._destroyed);

    if (this._destroyed) return;
    if (!this.mine().some(i => i.state === 'pending')) {
      this._delay = RETRY_MIN_MS;
      return;
    }
    if (document.visibilityState !== 'visible') return;
    this._timer = setTimeout(() => {
      if (document.visibilityState === 'visible') void this.kick();
    }, this._delay);
    this._delay = Math.min(this._delay * 2, RETRY_MAX_MS);
  }

  /** `stop`: no point in trying the next one now. */
  private async _send(start: OutboxItem): Promise<'next' | 'stop'> {
    let item = start;
    let progress = false;
    const stillMine = () => this.mine().some(i => i.clientId === item.clientId);
    const save = async (changes: Partial<OutboxItem>) => {
      item = { ...item, ...changes };
      await this._store.update(item);
    };

    try {
      if (item.serverId === undefined) {
        await this._addPlaceName(item, save);
        if (!stillMine()) return 'next';
        const body = { ...item.payload, ...item.resolution, client_id: item.clientId };
        const create$: Observable<{ id: number; merged_with?: unknown }> =
          item.kind === 'expense'
            ? this._trips.addExpense(item.tripId, body as unknown as TripExpensePayload)
            : this._trips.addMoment(item.tripId, body as unknown as TripMomentPayload);
        const saved = await firstValueFrom(
          create$.pipe(
            throwIfEmpty(() => new NotSentError()),
            timeout(SEND_TIMEOUT_MS),
          ),
        );
        progress = true;
        await save({ serverId: saved.id });
        void this._duplicatePrompt.showMerged(saved.merged_with as never);
      }

      for (const photo of [...item.photos]) {
        if (!stillMine()) return 'next';
        let fileId = photo.fileId;
        if (fileId === undefined) {
          const file = new File([photo.blob], photo.name, { type: photo.type });
          const context = UPLOAD_CONTEXT[item.kind];
          const request = await firstValueFrom(
            this._upload.requestUpload(file, context, item.serverId).pipe(timeout(SEND_TIMEOUT_MS)),
          );
          // Not `AbortSignal.timeout`: missing before iOS 16.
          const abort = new AbortController();
          const timer = setTimeout(() => abort.abort(), PUT_TIMEOUT_MS);
          try {
            await this._upload.putFile(request.uploadUrl, file, abort.signal);
          } finally {
            clearTimeout(timer);
          }
          fileId = request.fileId;
          // Kept before confirming: from here on only the confirmation is repeated.
          await save({ photos: item.photos.map(p => (p.id === photo.id ? { ...p, fileId } : p)) });
        }
        try {
          await firstValueFrom(this._upload.confirmUpload(fileId).pipe(timeout(SEND_TIMEOUT_MS)));
        } catch (err) {
          // Refused, so nothing was confirmed: the next try starts this photo over.
          if (err instanceof HttpErrorResponse && (err.status === 400 || err.status === 404)) {
            await save({ photos: item.photos.map(p => (p.id === photo.id ? { ...p, fileId: undefined } : p)) });
          }
          throw err;
        }
        progress = true;
        await save({ photos: item.photos.filter(p => p.id !== photo.id) });
      }

      await this._store.remove(item.clientId);
      this._delay = RETRY_MIN_MS;
      return 'next';
    } catch (err) {
      return this._failed(err, save);
    } finally {
      if (progress) this._announce(item);
    }
  }

  private async _failed(err: unknown, save: (changes: Partial<OutboxItem>) => Promise<void>): Promise<'next' | 'stop'> {
    const http = err instanceof HttpErrorResponse ? err : null;
    const code: string | undefined = http?.error?.code;
    // Temporary: the item stays as it is. A server error does not hold back the items after it.
    if (http && http.status >= 500) return 'next';
    if (isNetworkError(err) || http?.status === 401 || code === 'LEGAL_ACCEPTANCE_REQUIRED') return 'stop';

    const duplicate = this._duplicatePrompt.parse(err);
    await save({
      state: 'attention',
      // The auth interceptor answers a switched-off feature with an empty completion.
      errorCode: err instanceof NotSentError ? 'FEATURE_DISABLED' : code,
      errorStatus: http?.status,
      duplicate: duplicate ?? undefined,
      // A refused answer (the other entry changed) is asked again.
      resolution: undefined,
    });
    return 'next';
  }

  /** Best effort, once: coordinates picked without signal have no place name yet. */
  private async _addPlaceName(item: OutboxItem, save: (changes: Partial<OutboxItem>) => Promise<void>): Promise<void> {
    const { latitude, longitude, location_name, country_code } = item.payload as Partial<TripMomentPayload>;
    if (item.geocoded || location_name || latitude == null || longitude == null) return;
    let payload = item.payload;
    try {
      const place = await firstValueFrom(this._trips.reverseGeocode(latitude, longitude).pipe(timeout(GEOCODE_TIMEOUT_MS)));
      if (place.location_name) {
        payload = {
          ...payload,
          location_name: place.location_name.slice(0, 200),
          country_code: country_code ?? place.country_code,
        };
      }
    } catch {
      // Sent without a name.
    }
    await save({ payload, geocoded: true });
  }

  private _announce(item: OutboxItem): void {
    const scope = this.scope();
    if (scope) this._responses.markOutdated(key => key.startsWith(`${scopeKey(scope)}/trip`));
    this._trips.notifyChanged();
    this._sent$.next(item.tripId);
  }
}
