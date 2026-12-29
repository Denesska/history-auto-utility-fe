import { Injectable } from '@angular/core';

export const OFFLINE_DB_NAME = 'hau-offline';
export const RESPONSES_STORE = 'responses';
export const OUTBOX_STORE = 'outbox';
/** 1: saved answers. 2: the outbox. Upgrades only add stores, so nothing saved is lost. */
const DB_VERSION = 2;

/** The one IndexedDB database behind the saved answers and the outbox. */
@Injectable({ providedIn: 'root' })
export class OfflineDb {
  private _db: Promise<IDBDatabase | null> | null = null;

  /** `null` when IndexedDB is unavailable; the next call tries again. */
  open(): Promise<IDBDatabase | null> {
    this._db ??= new Promise<IDBDatabase | null>(resolve => {
      const fail = () => {
        this._db = null;
        resolve(null);
      };
      try {
        const request = indexedDB.open(OFFLINE_DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(RESPONSES_STORE)) db.createObjectStore(RESPONSES_STORE, { keyPath: 'key' });
          if (!db.objectStoreNames.contains(OUTBOX_STORE)) db.createObjectStore(OUTBOX_STORE, { keyPath: 'clientId' });
        };
        request.onsuccess = () => {
          request.result.onversionchange = () => {
            request.result.close();
            this._db = null;
          };
          resolve(request.result);
        };
        request.onerror = fail;
        request.onblocked = fail;
      } catch {
        fail();
      }
    });
    return this._db;
  }
}
