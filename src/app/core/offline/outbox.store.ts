import { inject, Injectable, signal } from '@angular/core';
import { OfflineDb, OUTBOX_STORE } from './offline-db';
import { OFFLINE_CACHE_ENABLED } from './offline-cache.enabled';

export interface OutboxPhoto {
  id: string;
  /** Already stripped of metadata and shrunk. */
  blob: Blob;
  name: string;
  type: string;
  /** Set once the file itself is uploaded: from then on only the confirmation is retried. */
  fileId?: number;
}

/** Something created on the phone that the server does not (completely) have yet. */
export interface OutboxItem {
  clientId: string;
  userId: string;
  context: string;
  tripId: number;
  kind: 'expense' | 'moment';
  payload: Record<string, unknown>;
  /** The photos still to be uploaded. */
  photos: OutboxPhoto[];
  createdAt: number;
  /** `attention`: the server refused it; it waits for the user. */
  state: 'pending' | 'attention';
  errorCode?: string;
  errorStatus?: number;
  /** What the server said about a possible duplicate, for asking the user later. */
  duplicate?: unknown;
  /** The user's answer to that question, sent along with the payload. */
  resolution?: Record<string, unknown>;
  /** Id of the created row; set means only photos are left. */
  serverId?: number;
  /** The place name was already looked up. */
  geocoded?: boolean;
}

/** A transaction this slow counts as failed (the same client id makes a late commit harmless). */
const OP_TIMEOUT_MS = 10_000;

/**
 * The outbox in IndexedDB. Unlike the saved answers, a failed write is reported (`false`), and a
 * wipe of the saved answers never touches it. `items` mirrors all users' items: filter by scope.
 */
@Injectable({ providedIn: 'root' })
export class OutboxStore {
  private readonly _db = inject(OfflineDb);
  readonly enabled = inject(OFFLINE_CACHE_ENABLED);

  private readonly _items = signal<OutboxItem[]>([]);
  /** Oldest first. */
  readonly items = this._items.asReadonly();

  private _loaded: Promise<void> | null = null;

  constructor() {
    void this.load();
  }

  load(): Promise<void> {
    if (!this.enabled) return Promise.resolve();
    this._loaded ??= this._run('readonly', store => store.getAll() as IDBRequest<OutboxItem[]>).then(result => {
      if (result.ok) this._items.set([...result.value].sort((a, b) => a.createdAt - b.createdAt));
      else this._loaded = null;
    });
    return this._loaded;
  }

  /** `true` only once the item is really on the disk. */
  async add(item: OutboxItem): Promise<boolean> {
    if (!this.enabled) return false;
    await this.load();
    const result = await this._run('readwrite', store => store.put(item));
    if (result.ok) this._mirror(item.clientId, item);
    return result.ok;
  }

  /** Changes an item that is still there; one deleted meanwhile stays deleted. */
  async update(item: OutboxItem): Promise<boolean> {
    let found = false;
    const result = await this._run('readwrite', store => {
      const request = store.getKey(item.clientId);
      request.onsuccess = () => {
        found = request.result !== undefined;
        if (found) store.put(item);
      };
      return request;
    });
    if (result.ok && found) this._mirror(item.clientId, item);
    return result.ok && found;
  }

  async remove(clientId: string): Promise<boolean> {
    const result = await this._run('readwrite', store => store.delete(clientId));
    if (result.ok) this._mirror(clientId, null);
    return result.ok;
  }

  /** Explicit logout or account deletion. */
  async removeForUser(userId: string): Promise<void> {
    await this.load();
    for (const item of this._items().filter(i => i.userId === userId)) await this.remove(item.clientId);
  }

  private _mirror(clientId: string, item: OutboxItem | null): void {
    this._items.update(items => {
      const others = items.filter(i => i.clientId !== clientId);
      return item ? [...others, item].sort((a, b) => a.createdAt - b.createdAt) : others;
    });
  }

  private async _run<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<{ ok: true; value: T } | { ok: false }> {
    const db = await this._db.open();
    if (!db) return { ok: false };
    return new Promise(resolve => {
      const timer = setTimeout(() => resolve({ ok: false }), OP_TIMEOUT_MS);
      const settle = (result: { ok: true; value: T } | { ok: false }) => {
        clearTimeout(timer);
        resolve(result);
      };
      try {
        const tx = db.transaction(OUTBOX_STORE, mode);
        const request = work(tx.objectStore(OUTBOX_STORE));
        tx.oncomplete = () => settle({ ok: true, value: request.result });
        tx.onerror = () => settle({ ok: false });
        tx.onabort = () => settle({ ok: false });
      } catch {
        settle({ ok: false });
      }
    });
  }
}
