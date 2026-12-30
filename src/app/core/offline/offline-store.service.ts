import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { OFFLINE_CACHE_ENABLED } from './offline-cache.enabled';
import { OfflineDb, RESPONSES_STORE as STORE } from './offline-db';

export interface SavedResponse {
  body: unknown;
  savedAt: number;
  /** Something was written after this was saved: only good when there is no answer at all. */
  outdated: boolean;
}

interface ResponseRecord {
  key: string;
  body: string;
  savedAt: number;
  outdated: boolean;
}

export const MAX_SAVED_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_SAVED_ENTRIES = 60;
/** The app cannot start without this one, so the entry cap never drops it. */
const ALWAYS_KEPT = '|/app-data/initial';
/** A hanging IndexedDB must not hang the request waiting for it. */
const OP_TIMEOUT_MS = 3000;
/** How long an answer that arrived too late for its request counts as fresh. */
export const LATE_FRESH_MS = 60_000;
/** Late answers arriving close together cause one reload. */
export const LATE_RELOAD_DEBOUNCE_MS = 500;

/**
 * Saved copies of API answers in IndexedDB. Keys start with "<user>|<context>|", see the interceptor.
 * Everything is best effort: blocked or full storage never throws.
 * The outbox lives in the same database but in its own store (outbox.store.ts): a wipe here keeps it.
 */
@Injectable({ providedIn: 'root' })
export class OfflineStore {
  private readonly _db = inject(OfflineDb);
  /** Operations run one after another, so a read sees the writes asked for before it. */
  private _queue: Promise<unknown> = Promise.resolve();
  private _generation = 0;
  private _writeSeq = 0;
  /** Key -> when its late answer was saved. */
  private readonly _lateFresh = new Map<string, number>();
  /** Keys that already caused a reload and have not answered in time since. */
  private readonly _lateReloaded = new Set<string>();
  private _lateTimer: ReturnType<typeof setTimeout> | undefined;

  private readonly _staleSince = signal<number | null>(null);
  /** When the oldest saved data now on screen was saved; `null` when the data is fresh. */
  readonly staleSince = this._staleSince.asReadonly();

  private readonly _reload$ = new Subject<void>();
  /** The signal may be back while saved data is shown: visible screens reload. */
  readonly reload$ = this._reload$.asObservable();

  /** Changes on every wipe: an answer to a request from before it must not be saved. */
  get generation(): number {
    return this._generation;
  }

  /** Changes on every write to the server: an answer requested before it is already outdated. */
  get writeSeq(): number {
    return this._writeSeq;
  }

  private readonly _enabled = inject(OFFLINE_CACHE_ENABLED);

  constructor() {
    if (!this._enabled) return;
    const reload = () => {
      if (this._staleSince() !== null && document.visibilityState === 'visible') this._reload$.next();
    };
    window.addEventListener('online', reload);
    document.addEventListener('visibilitychange', reload);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', reload);
      document.removeEventListener('visibilitychange', reload);
      clearTimeout(this._lateTimer);
      this._reload$.complete();
    });
  }

  servedSaved(savedAt: number): void {
    this._staleSince.update(current => (current === null ? savedAt : Math.min(current, savedAt)));
  }

  receivedFresh(): void {
    this._staleSince.set(null);
  }

  /**
   * The answer came after the saved copy was already shown, and is now saved. If it differs from
   * that copy the screens reload. Once per key until it answers in time again, so that a slow
   * network cannot keep the reloads going.
   */
  lateAnswer(key: string, changed: boolean): void {
    this._lateFresh.set(key, Date.now());
    if (!changed) {
      this.receivedFresh();
      return;
    }
    if (this._lateReloaded.has(key)) return;
    this._lateReloaded.add(key);
    clearTimeout(this._lateTimer);
    this._lateTimer = setTimeout(() => {
      if (document.visibilityState === 'visible') this._reload$.next();
    }, LATE_RELOAD_DEBOUNCE_MS);
  }

  answeredInTime(key: string): void {
    this._lateFresh.delete(key);
    this._lateReloaded.delete(key);
  }

  isLateFresh(key: string): boolean {
    const at = this._lateFresh.get(key);
    return at !== undefined && Date.now() - at < LATE_FRESH_MS;
  }

  async get(key: string): Promise<SavedResponse | null> {
    const record = await this._run('readonly', store => store.get(key) as IDBRequest<ResponseRecord | undefined>);
    if (!record || Date.now() - record.savedAt > MAX_SAVED_AGE_MS) return null;
    try {
      return { body: JSON.parse(record.body), savedAt: record.savedAt, outdated: record.outdated };
    } catch {
      return null;
    }
  }

  put(key: string, body: unknown, options: { generation: number; outdated: boolean }): void {
    if (options.generation !== this._generation) return;
    let text: string;
    try {
      text = JSON.stringify(body);
    } catch {
      return;
    }
    const record: ResponseRecord = { key, body: text, savedAt: Date.now(), outdated: options.outdated };
    void this._run('readwrite', store => store.put(record));
    this._prune();
  }

  /** After a write: every matching copy stays usable, but only when there is no answer at all. */
  markOutdated(matches: (key: string) => boolean): void {
    this._writeSeq++;
    void this._run('readwrite', store => {
      const request = store.getAll() as IDBRequest<ResponseRecord[]>;
      request.onsuccess = () => {
        for (const record of request.result) {
          if (matches(record.key)) store.put({ ...record, outdated: true });
        }
      };
      return request;
    });
  }

  remove(matches: (key: string) => boolean): void {
    void this._run('readwrite', store => {
      const request = store.getAllKeys();
      request.onsuccess = () => {
        for (const key of request.result) {
          if (matches(String(key))) store.delete(key);
        }
      };
      return request;
    });
  }

  /** Logout, session end, another account: nothing of the previous user stays on the device. */
  clear(): Promise<void> {
    if (!this._enabled) return Promise.resolve();
    this._generation++;
    this._staleSince.set(null);
    this._lateFresh.clear();
    this._lateReloaded.clear();
    clearTimeout(this._lateTimer);
    return this._run('readwrite', store => store.clear()).then(() => undefined);
  }

  private _prune(): void {
    void this._run('readwrite', store => {
      const request = store.getAll() as IDBRequest<ResponseRecord[]>;
      request.onsuccess = () => {
        const oldest = Date.now() - MAX_SAVED_AGE_MS;
        let kept = 0;
        for (const record of [...request.result].sort((a, b) => b.savedAt - a.savedAt)) {
          const expired = record.savedAt < oldest;
          if (!expired && record.key.endsWith(ALWAYS_KEPT)) continue;
          if (expired || ++kept > MAX_SAVED_ENTRIES) store.delete(record.key);
        }
      };
      return request;
    });
  }

  /** One transaction; resolves with the request's result, or `undefined` on any failure. */
  private _run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    const run = async (): Promise<T | undefined> => {
      const db = await this._db.open();
      if (!db) return undefined;
      return new Promise<T | undefined>(resolve => {
        try {
          const tx = db.transaction(STORE, mode);
          const request = work(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(request.result);
          tx.onerror = () => resolve(undefined);
          tx.onabort = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      });
    };
    const next = this._queue.then(
      () =>
        new Promise<T | undefined>(resolve => {
          const timer = setTimeout(() => resolve(undefined), OP_TIMEOUT_MS);
          run()
            .catch(() => undefined)
            .then(result => {
              clearTimeout(timer);
              resolve(result);
            });
        }),
    );
    this._queue = next;
    return next;
  }
}
