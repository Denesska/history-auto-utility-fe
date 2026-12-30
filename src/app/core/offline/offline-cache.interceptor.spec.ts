import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AUTH_TOKEN_PROVIDER } from '../auth-token-provider';
import { SessionContext, SessionContextService } from '../session/session-context.service';
import { offlineCacheInterceptor, SLOW_ANSWER_MS } from './offline-cache.interceptor';
import { OFFLINE_CACHE_ENABLED } from './offline-cache.enabled';
import { OFFLINE_DATABASE_NAME } from './offline-db';
import { deleteOfflineTestDb, newOfflineTestDb } from './offline-db.testing';
import {
  LATE_FRESH_MS,
  LATE_RELOAD_DEBOUNCE_MS,
  MAX_SAVED_AGE_MS,
  MAX_SAVED_ENTRIES,
  OfflineStore,
} from './offline-store.service';

describe('offlineCacheInterceptor', () => {
  const api = environment.apiUrl;
  const token = (sub: number) => `x.${btoa(JSON.stringify({ sub }))}.y`;
  let user: number | null;
  let context: SessionContext | null;
  let client: HttpClient;
  let http: HttpTestingController;
  let store: OfflineStore;
  let dbName: string;

  function setup(enabled = true): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([offlineCacheInterceptor])),
        provideHttpClientTesting(),
        { provide: OFFLINE_CACHE_ENABLED, useValue: enabled },
        { provide: OFFLINE_DATABASE_NAME, useValue: dbName },
        { provide: AUTH_TOKEN_PROVIDER, useValue: { getToken: () => (user ? token(user) : null) } },
        { provide: SessionContextService, useValue: { context: () => context } },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(OfflineStore);
  }

  beforeEach(async () => {
    dbName = newOfflineTestDb();
    user = 1;
    context = { type: 'personal' } as SessionContext;
    setup();
    await store.clear();
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    await deleteOfflineTestDb(dbName);
  });

  /** Lets the queued IndexedDB operations finish. */
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await store.get('none');
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  };

  interface Call {
    request: TestRequest | null;
    values: unknown[];
    errors: any[];
    completed: boolean;
  }

  async function call(path: string, method = 'GET'): Promise<Call> {
    const result: Call = { request: null, values: [], errors: [], completed: false };
    client.request(method, `${api}${path}`).subscribe({
      next: value => result.values.push(value),
      error: error => result.errors.push(error),
      complete: () => (result.completed = true),
    });
    await settle();
    result.request = http.match(`${api}${path}`)[0] ?? null;
    return result;
  }

  async function save(path: string, body: object): Promise<void> {
    (await call(path)).request!.flush(body);
    await settle();
  }

  const noSignal = (c: Call) => c.request!.error(new ProgressEvent('error'));
  const fail = (c: Call, status: number) => c.request!.flush(null, { status, statusText: 'x' });

  async function offlineAnswer(path: string): Promise<Call> {
    const c = await call(path);
    noSignal(c);
    await settle();
    return c;
  }

  for (const path of ['/app-data/initial', '/trip', '/trip/shared', '/trip/car/3', '/trip/7', '/trip/7/photos', '/trip/7/highlights']) {
    it(`answers ${path} from the saved copy when there is no signal`, async () => {
      await save(path, { a: 1 });
      const c = await offlineAnswer(path);
      expect(c.values).toEqual([{ a: 1 }]);
      expect(c.completed).toBeTrue();
      expect(store.staleSince()).not.toBeNull();
    });
  }

  it('also falls back on 502, 503 and 504, and clears the notice on a fresh answer', async () => {
    await save('/trip', { a: 1 });
    for (const status of [502, 503, 504]) {
      const c = await call('/trip');
      fail(c, status);
      await settle();
      expect(c.values).toEqual([{ a: 1 }]);
    }
    await save('/trip', { a: 2 });
    expect(store.staleSince()).toBeNull();
  });

  it('keeps the original error without a saved copy', async () => {
    const c = await offlineAnswer('/trip');
    expect(c.errors[0].status).toBe(0);
    expect(store.staleSince()).toBeNull();
  });

  it('never replaces a 401, 403, 404 or 500, and drops a trip the server refuses', async () => {
    for (const status of [401, 403, 404, 500]) {
      await save('/trip/7', { a: 1 });
      const c = await call('/trip/7');
      fail(c, status);
      await settle();
      expect(c.errors[0].status).toBe(status);
      expect(c.values).toEqual([]);
    }
    for (const status of [403, 404]) {
      await save('/trip/7', { a: 1 });
      await save('/trip/7/photos', { p: 1 });
      fail(await call('/trip/7'), status);
      await settle();
      expect((await offlineAnswer('/trip/7')).values).toEqual([]);
      expect((await offlineAnswer('/trip/7/photos')).values).toEqual([]);
    }
  });

  it('leaves other paths alone', async () => {
    for (const path of ['/auth/me', '/trip/7/access', '/car/1']) {
      await save(path, { a: 1 });
      expect((await offlineAnswer(path)).values).toEqual([]);
    }
  });

  it('keeps users and contexts apart, and does nothing when either is unknown', async () => {
    await save('/trip', { a: 1 });
    user = 2;
    expect((await offlineAnswer('/trip')).values).toEqual([]);
    user = 1;
    context = { type: 'business', orgId: 5 } as SessionContext;
    expect((await offlineAnswer('/trip')).values).toEqual([]);
    context = { type: 'business', orgId: null } as SessionContext;
    expect((await offlineAnswer('/trip')).values).toEqual([]);
    context = null;
    expect((await offlineAnswer('/trip')).values).toEqual([]);
    context = { type: 'personal' } as SessionContext;
    user = null;
    expect((await offlineAnswer('/trip')).values).toEqual([]);
  });

  it('forgets everything on a wipe, including answers still on their way', async () => {
    await save('/trip', { a: 1 });
    const pending = await call('/trip/shared');
    await store.clear();
    pending.request!.flush({ b: 1 });
    await settle();
    expect((await offlineAnswer('/trip')).values).toEqual([]);
    expect((await offlineAnswer('/trip/shared')).values).toEqual([]);
  });

  /** A request whose saved copy is shown after 6 s while the answer is still on its way. */
  async function slowCall(path: string): Promise<{ request: TestRequest; values: unknown[] }> {
    jasmine.clock().install();
    const values: unknown[] = [];
    client.get(`${api}${path}`).subscribe(value => values.push(value));
    const request = http.expectOne(`${api}${path}`);
    jasmine.clock().tick(SLOW_ANSWER_MS);
    jasmine.clock().uninstall();
    await settle();
    return { request, values };
  }

  const debounced = () => new Promise(resolve => setTimeout(resolve, LATE_RELOAD_DEBOUNCE_MS + 100));

  it('shows the copy after 6 s, then reloads with the late answer without asking again', async () => {
    let reloads = 0;
    await save('/trip', { a: 1 });
    await save('/trip/shared', { s: 1 });
    store.reload$.subscribe(() => reloads++);
    const first = await slowCall('/trip');
    const second = await slowCall('/trip/shared');
    expect(first.values).toEqual([{ a: 1 }]);
    expect(first.request.cancelled).toBeFalse();

    first.request.flush({ a: 2 });
    second.request.flush({ s: 2 });
    await settle();
    await debounced();
    expect(first.values).toEqual([{ a: 1 }]);
    expect(reloads).toBe(1);

    const again = await call('/trip');
    expect(again.request).toBeNull();
    expect(again.values).toEqual([{ a: 2 }]);
    expect(store.staleSince()).toBeNull();
  });

  it('terminates on a network that stays slow', async () => {
    let reloads = 0;
    await save('/trip', { a: 1 });
    store.reload$.subscribe(() => reloads++);
    const realNow = Date.now.bind(Date);
    let offset = 0;
    spyOn(Date, 'now').and.callFake(() => realNow() + offset);

    for (let i = 2; i <= 4; i++) {
      // Each round starts after the late answer stopped counting as fresh.
      offset += LATE_FRESH_MS + 1;
      const slow = await slowCall('/trip');
      slow.request.flush({ a: i });
      await settle();
      await debounced();
    }
    expect(reloads).toBe(1);
  });

  it('does not reload when the late answer is what is already shown', async () => {
    let reloads = 0;
    await save('/trip', { a: 1 });
    store.reload$.subscribe(() => reloads++);
    const slow = await slowCall('/trip');
    slow.request.flush({ a: 1 });
    await settle();
    await debounced();
    expect(reloads).toBe(0);
    expect(store.staleSince()).toBeNull();
  });

  it('forgets late answers after a write, after a wipe, and does not reload a hidden app', async () => {
    let reloads = 0;
    await save('/trip', { a: 1 });
    store.reload$.subscribe(() => reloads++);
    const hidden = spyOnProperty(document, 'visibilityState').and.returnValue('hidden');
    const slow = await slowCall('/trip');
    slow.request.flush({ a: 2 });
    await settle();
    await debounced();
    expect(reloads).toBe(0);
    hidden.and.returnValue('visible');

    (await call('/trip/expense/4', 'DELETE')).request!.flush({});
    await settle();
    const afterWrite = await call('/trip');
    expect(afterWrite.request).not.toBeNull();
    afterWrite.request!.flush({ a: 3 });
    await settle();

    await store.clear();
    expect(store.isLateFresh(`1|p|/trip`)).toBeFalse();
  });

  it('cancels the request when the subscriber leaves before an answer', () => {
    const subscription = client.get(`${api}/trip`).subscribe();
    const request = http.expectOne(`${api}/trip`);
    subscription.unsubscribe();
    expect(request.cancelled).toBeTrue();
  });

  it('answers at once when the device says it is offline', async () => {
    await save('/trip', { a: 1 });
    spyOnProperty(navigator, 'onLine').and.returnValue(false);
    const c = await call('/trip');
    expect(c.request).toBeNull();
    expect(c.values).toEqual([{ a: 1 }]);
  });

  it('after a write, uses the trip copies only when there is no answer at all', async () => {
    await save('/trip/7', { a: 1 });
    (await call('/trip/expense/4', 'DELETE')).request!.flush({});
    await settle();

    jasmine.clock().install();
    const values: unknown[] = [];
    client.get(`${api}/trip/7`).subscribe(value => values.push(value));
    const slow = http.expectOne(`${api}/trip/7`);
    jasmine.clock().tick(SLOW_ANSWER_MS);
    jasmine.clock().uninstall();
    await settle();
    expect(values).toEqual([]);

    slow.error(new ProgressEvent('error'));
    await settle();
    expect(values).toEqual([{ a: 1 }]);
  });

  it('removes the copy of a deleted trip', async () => {
    await save('/trip/7', { a: 1 });
    (await call('/trip/7', 'DELETE')).request!.flush({});
    await settle();
    expect((await offlineAnswer('/trip/7')).values).toEqual([]);
  });

  it('drops old copies and keeps at most the newest entries, never the start data', async () => {
    const realNow = Date.now.bind(Date);
    let now = realNow() - MAX_SAVED_AGE_MS - 1000;
    spyOn(Date, 'now').and.callFake(() => now);
    store.put('old', 1, { generation: store.generation, outdated: false });
    await settle();
    now = realNow();
    expect(await store.get('old')).toBeNull();

    store.put('1|p|/app-data/initial', 1, { generation: store.generation, outdated: false });
    for (let i = 0; i <= MAX_SAVED_ENTRIES; i++) {
      now++;
      store.put(`k${i}`, i, { generation: store.generation, outdated: false });
    }
    await settle();
    expect(await store.get('k0')).toBeNull();
    expect(await store.get('k1')).not.toBeNull();
    expect(await store.get('1|p|/app-data/initial')).not.toBeNull();
  });

  it('is harmless when IndexedDB fails', async () => {
    TestBed.resetTestingModule();
    spyOn(indexedDB, 'open').and.throwError('blocked');
    setup();
    const ok = await call('/trip');
    ok.request!.flush({ a: 1 });
    expect(ok.values).toEqual([{ a: 1 }]);
    const failed = await offlineAnswer('/trip');
    expect(failed.errors[0].status).toBe(0);
    await store.clear();
  });

  it('changes nothing on the web', async () => {
    await save('/trip', { a: 1 });
    TestBed.resetTestingModule();
    setup(false);
    const c = await offlineAnswer('/trip');
    expect(c.errors[0].status).toBe(0);
    expect(c.values).toEqual([]);
  });
});
