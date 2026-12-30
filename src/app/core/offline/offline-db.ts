import { inject, Injectable, InjectionToken, OnDestroy } from '@angular/core';

export const OFFLINE_DB_NAME = 'hau-offline';
export const OFFLINE_DATABASE_NAME = new InjectionToken<string>('OFFLINE_DATABASE_NAME', {
  providedIn: 'root',
  factory: () => OFFLINE_DB_NAME,
});
export const RESPONSES_STORE = 'responses';
export const OUTBOX_STORE = 'outbox';
/** 1: saved answers. 2: the outbox. Upgrades only add stores, so nothing saved is lost. */
const DB_VERSION = 2;

/** The one IndexedDB database behind the saved answers and the outbox. */
@Injectable({ providedIn: 'root' })
export class OfflineDb implements OnDestroy {
  private readonly _name = inject(OFFLINE_DATABASE_NAME);
  private _db: Promise<IDBDatabase | null> | null = null;
  private _connection: IDBDatabase | null = null;
  private _destroyed = false;

  /** `null` when IndexedDB is unavailable; the next call tries again. */
  open(): Promise<IDBDatabase | null> {
    if (this._destroyed) return Promise.resolve(null);
    if (this._db) return this._db;

    // Set the cached promise before opening. IndexedDB can throw synchronously
    // (for example, when storage is disabled), and that failure must clear it.
    let resolve!: (db: IDBDatabase | null) => void;
    const pending = new Promise<IDBDatabase | null>(done => (resolve = done));
    this._db = pending;
    const fail = () => {
      if (this._db === pending) this._db = null;
      resolve(null);
    };

    try {
      const request = indexedDB.open(this._name, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(RESPONSES_STORE)) db.createObjectStore(RESPONSES_STORE, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(OUTBOX_STORE)) db.createObjectStore(OUTBOX_STORE, { keyPath: 'clientId' });
      };
      request.onsuccess = () => {
        const db = request.result;
        // A blocked request cannot be cancelled. It may still open later, after
        // a caller got null, retried, or its injector was destroyed. Never leak
        // that stale connection (it would block the next upgrade/deletion).
        if (this._destroyed || this._db !== pending) {
          db.close();
          resolve(null);
          return;
        }
        this._connection = db;
        db.onversionchange = () => {
          db.close();
          if (this._connection === db) {
            this._connection = null;
            this._db = null;
          }
        };
        resolve(db);
      };
      request.onerror = fail;
      request.onblocked = fail;
    } catch {
      fail();
    }

    return pending;
  }

  ngOnDestroy(): void {
    this._destroyed = true;
    this._connection?.close();
    this._connection = null;
    this._db = null;
  }
}
