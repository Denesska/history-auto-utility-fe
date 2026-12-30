import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { AUTH_TOKEN_PROVIDER } from '../auth-token-provider';
import { OFFLINE_DATABASE_NAME, OfflineDb, RESPONSES_STORE } from './offline-db';
import { deleteOfflineTestDb, newOfflineTestDb, transactionCommitted } from './offline-db.testing';
import { OFFLINE_CACHE_ENABLED } from './offline-cache.enabled';
import { OfflineStore } from './offline-store.service';
import { OutboxItem, OutboxStore } from './outbox.store';
import { UnsentLogoutService } from './unsent-logout.service';

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const item = (clientId: string, userId = '1', createdAt = 1): OutboxItem => ({
  clientId,
  userId,
  context: 'p',
  tripId: 7,
  kind: 'moment',
  payload: { text: clientId },
  photos: [{ id: 'ph', blob: new Blob(['x'], { type: 'image/jpeg' }), name: 'a.jpg', type: 'image/jpeg' }],
  createdAt,
  state: 'pending',
});

describe('outbox storage', () => {
  let role: string;
  let asked: number;
  let dbName: string;

  function setup(enabled = true): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: OFFLINE_CACHE_ENABLED, useValue: enabled },
        { provide: OFFLINE_DATABASE_NAME, useValue: dbName },
        { provide: AUTH_TOKEN_PROVIDER, useValue: { getToken: () => `x.${btoa(JSON.stringify({ sub: 1 }))}.y` } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        {
          provide: AlertController,
          useValue: {
            create: async () => {
              asked++;
              return { present: async () => undefined, onDidDismiss: async () => ({ role }) };
            },
          },
        },
      ],
    });
  }

  async function emptyOutbox(): Promise<OutboxStore> {
    setup();
    const store = TestBed.inject(OutboxStore);
    await store.load();
    for (const i of store.items()) await store.remove(i.clientId);
    return store;
  }

  beforeEach(() => {
    dbName = newOfflineTestDb();
    role = 'cancel';
    asked = 0;
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    await deleteOfflineTestDb(dbName);
  });

  it('upgrades a version 1 database without losing its saved answers', async () => {
    setup();
    const open = indexedDB.open(dbName, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(RESPONSES_STORE, { keyPath: 'key' });
    const v1 = await done(open);
    try {
      const tx = v1.transaction(RESPONSES_STORE, 'readwrite');
      const committed = transactionCommitted(tx);
      tx.objectStore(RESPONSES_STORE).put({ key: 'kept', body: 1 });
      await committed;
    } finally {
      v1.close();
    }

    const db = await TestBed.inject(OfflineDb).open();
    if (!db) throw new Error('The version 2 database could not be opened');
    expect(db.version).toBe(2);
    expect(db.objectStoreNames.contains('outbox')).toBeTrue();
    const kept = await done(db.transaction(RESPONSES_STORE, 'readonly').objectStore(RESPONSES_STORE).get('kept'));
    expect(kept.body).toBe(1);
  });

  it('retries after IndexedDB is synchronously unavailable', async () => {
    setup();
    const open = spyOn(indexedDB, 'open').and.throwError('Storage blocked');
    const database = TestBed.inject(OfflineDb);
    expect(await database.open()).toBeNull();
    open.and.callThrough();
    expect((await database.open())?.version).toBe(2);
  });

  it('closes a blocked open that succeeds late, and retries without leaking a connection', async () => {
    setup();
    const old = indexedDB.open(dbName, 1);
    old.onupgradeneeded = () => old.result.createObjectStore(RESPONSES_STORE, { keyPath: 'key' });
    const v1 = await done(old);
    const database = TestBed.inject(OfflineDb);
    try {
      // Deliberately keep the old connection open so the upgrade is blocked.
      expect(await database.open()).toBeNull();
    } finally {
      v1.close();
    }
    expect((await database.open())?.version).toBe(2);
    // afterEach deletes this unique test database; a leaked late connection would block it.
  });

  it('keeps items with their photo blobs across app starts, oldest first', async () => {
    const store = await emptyOutbox();
    expect(await store.add(item('b', '1', 2))).toBeTrue();
    expect(await store.add(item('a', '1', 1))).toBeTrue();

    setup();
    const again = TestBed.inject(OutboxStore);
    await again.load();
    expect(again.items().map(i => i.clientId)).toEqual(['a', 'b']);
    expect(await again.items()[0].photos[0].blob.text()).toBe('x');
  });

  it('reports a write that failed, and does not bring back a deleted item', async () => {
    const store = await emptyOutbox();
    const bad = { ...item('bad'), payload: { fn: () => undefined } };
    expect(await store.add(bad)).toBeFalse();
    expect(store.items()).toEqual([]);

    expect(await store.update(item('gone'))).toBeFalse();
    expect(store.items()).toEqual([]);
  });

  it('is not touched by a wipe of the saved answers (involuntary session end)', async () => {
    const store = await emptyOutbox();
    await store.add(item('a'));
    await TestBed.inject(OfflineStore).clear();

    setup();
    const again = TestBed.inject(OutboxStore);
    await again.load();
    expect(again.items().length).toBe(1);
  });

  it('asks before an explicit logout and deletes only that user\'s items', async () => {
    const store = await emptyOutbox();
    await store.add(item('mine', '1'));
    await store.add(item('theirs', '2'));
    const logout = TestBed.inject(UnsentLogoutService);

    expect(await logout.confirmLogout()).toBeFalse();
    expect(store.items().length).toBe(2);

    role = 'destructive';
    expect(await logout.confirmLogout()).toBeTrue();
    expect(store.items().map(i => i.clientId)).toEqual(['theirs']);

    expect(await logout.confirmLogout()).toBeTrue();
    expect(asked).toBe(2);
  });

  it('stores and asks nothing on the web', async () => {
    await emptyOutbox();
    setup(false);
    const store = TestBed.inject(OutboxStore);
    expect(await store.add(item('a'))).toBeFalse();
    expect(await TestBed.inject(UnsentLogoutService).confirmLogout()).toBeTrue();
    expect(asked).toBe(0);
  });
});
