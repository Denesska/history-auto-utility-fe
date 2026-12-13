import { Injectable } from '@angular/core';

export type TripDraftKind = 'expense' | 'memory';

/** A form that was open when the page went away (reload, or the browser discarding the tab during the camera). */
export interface TripDraft {
  v: 1;
  kind: TripDraftKind;
  tripId: number;
  /** Expense: the expense being edited (`null` = adding). Memory: the expense an added memory is linked to. */
  expenseId: number | null;
  /** Memory only: the memory being edited (`null` = adding). */
  momentId: number | null;
  /** Panel-specific snapshot (form raw values, rating, location, ...). */
  values: Record<string, unknown>;
  savedAt: number;
}

/** What a panel gets back to prefill itself: the draft plus its staged files. */
export interface TripDraftRestore {
  draft: TripDraft;
  files: { file: File; flag: boolean }[];
}

const DRAFT_VERSION = 1;
const MAX_AGE_MS = 3 * 60 * 60 * 1000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const KEY_PREFIX = 'hau.trip-draft.';
const DB_NAME = 'hau-trip-drafts';
const STORE = 'photos';

interface PhotoRecord {
  key: string;
  trip: number;
  index: number;
  blob: Blob;
  name: string;
  type: string;
  flag: boolean;
}

/**
 * Keeps the open expense / memory form across a page reload (Android Chrome can discard the tab while the
 * camera is open). Form values go to sessionStorage (one draft per trip), staged photos to IndexedDB.
 * Everything is best effort: blocked storage never throws, the forms work without it.
 */
@Injectable({ providedIn: 'root' })
export class TripDraftService {
  private _db: Promise<IDBDatabase | null> | null = null;
  /** IndexedDB writes run one after another so a late `saveFiles` can't resurrect a cleared draft's photos. */
  private _queue: Promise<void> = Promise.resolve();

  save(draft: Omit<TripDraft, 'v' | 'savedAt'>): void {
    try {
      const full: TripDraft = { ...draft, v: DRAFT_VERSION, savedAt: Date.now() };
      sessionStorage.setItem(this._key(draft.tripId), JSON.stringify(full));
    } catch {
      /* storage blocked or full: no draft */
    }
  }

  /** The stored draft of a trip, or null (missing, wrong version, older than 3 hours, unreadable). */
  read(tripId: number): TripDraft | null {
    try {
      const raw = sessionStorage.getItem(this._key(tripId));
      if (!raw) return null;
      const d = JSON.parse(raw) as TripDraft;
      if (d?.v !== DRAFT_VERSION || d.tripId !== tripId || (d.kind !== 'expense' && d.kind !== 'memory')) return null;
      if (!(Date.now() - d.savedAt < MAX_AGE_MS)) return null;
      return d;
    } catch {
      return null;
    }
  }

  /** Draft plus its staged files, ready for a panel. */
  async load(tripId: number): Promise<TripDraftRestore | null> {
    const draft = this.read(tripId);
    if (!draft) return null;
    return { draft, files: await this._readFiles(tripId) };
  }

  /** Drops the draft and its staged files. */
  clear(tripId: number): void {
    try {
      sessionStorage.removeItem(this._key(tripId));
    } catch {
      /* ignore */
    }
    void this._enqueue(() => this._deleteFiles(tripId));
  }

  /** Replaces the staged files of a trip's draft (files over 15 MB are skipped). */
  saveFiles(tripId: number, files: { file: File; flag: boolean }[]): Promise<void> {
    return this._enqueue(() => this._saveFiles(tripId, files));
  }

  private _enqueue(task: () => Promise<void>): Promise<void> {
    this._queue = this._queue.then(task, task);
    return this._queue;
  }

  private async _saveFiles(tripId: number, files: { file: File; flag: boolean }[]): Promise<void> {
    try {
      const db = await this._open();
      if (!db) return;
      await this._deleteFiles(tripId);
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      files
        .filter(f => f.file.size <= MAX_FILE_BYTES)
        .forEach((f, index) => {
          const rec: PhotoRecord = {
            key: `${tripId}#${index}`,
            trip: tripId,
            index,
            blob: f.file,
            name: f.file.name,
            type: f.file.type,
            flag: f.flag,
          };
          store.put(rec);
        });
      await this._done(tx);
    } catch {
      /* best effort */
    }
  }

  private async _readFiles(tripId: number): Promise<{ file: File; flag: boolean }[]> {
    try {
      const db = await this._open();
      if (!db) return [];
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).index('trip').getAll(tripId);
      const rows = await new Promise<PhotoRecord[]>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as PhotoRecord[]);
        req.onerror = () => reject(req.error);
      });
      return rows
        .sort((a, b) => a.index - b.index)
        .map(r => ({ file: new File([r.blob], r.name, { type: r.type }), flag: r.flag }));
    } catch {
      return [];
    }
  }

  private async _deleteFiles(tripId: number): Promise<void> {
    try {
      const db = await this._open();
      if (!db) return;
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const req = store.index('trip').openKeyCursor(IDBKeyRange.only(tripId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        store.delete(cursor.primaryKey);
        cursor.continue();
      };
      await this._done(tx);
    } catch {
      /* ignore */
    }
  }

  private _open(): Promise<IDBDatabase | null> {
    this._db ??= new Promise<IDBDatabase | null>(resolve => {
      try {
        if (typeof indexedDB === 'undefined') return resolve(null);
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore(STORE, { keyPath: 'key' });
          store.createIndex('trip', 'trip');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this._db;
  }

  private _done(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  private _key(tripId: number): string {
    return `${KEY_PREFIX}${tripId}`;
  }
}
