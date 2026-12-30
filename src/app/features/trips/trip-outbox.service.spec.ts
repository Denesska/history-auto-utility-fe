import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ToastController } from '@ionic/angular';
import { TranslocoService } from '@jsverse/transloco';
import { EMPTY, Observable, of, Subject, throwError } from 'rxjs';
import { AUTH_TOKEN_PROVIDER } from '@hau/core/auth-token-provider';
import { OFFLINE_CACHE_ENABLED } from '@hau/core/offline/offline-cache.enabled';
import { OFFLINE_DATABASE_NAME } from '@hau/core/offline/offline-db';
import { deleteOfflineTestDb, newOfflineTestDb } from '@hau/core/offline/offline-db.testing';
import { OfflineStore } from '@hau/core/offline/offline-store.service';
import { OutboxItem, OutboxStore } from '@hau/core/offline/outbox.store';
import { SessionContextService } from '@hau/core/session/session-context.service';
import { UploadService } from '@hau/core/upload/upload.service';
import { DuplicateExpensePromptService } from '@hau/shared/services/duplicate-expense-prompt.service';
import { TripOutboxService } from './trip-outbox.service';
import { TripsService } from './trips.service';

const fail = (status: number, code?: string) => throwError(() => new HttpErrorResponse({ status, error: { code } }));

const reply = (body: object) => of(body) as Observable<never>;

describe('TripOutboxService', () => {
  let user: number;
  let orgId: number | null;
  let dbName: string;
  let service: TripOutboxService;
  let store: OutboxStore;
  let trips: jasmine.SpyObj<TripsService>;
  let upload: jasmine.SpyObj<UploadService>;

  async function setup(enabled = true): Promise<void> {
    TestBed.resetTestingModule();
    trips = jasmine.createSpyObj<TripsService>('TripsService', ['addExpense', 'addMoment', 'reverseGeocode', 'notifyChanged']);
    trips.addMoment.and.returnValue(reply({ id: 50 }));
    trips.reverseGeocode.and.returnValue(fail(0));
    upload = jasmine.createSpyObj<UploadService>('UploadService', ['prepare', 'requestUpload', 'putFile', 'confirmUpload']);
    upload.requestUpload.and.returnValue(reply({ fileId: 9, uploadUrl: 'u' }));
    upload.putFile.and.resolveTo();
    upload.confirmUpload.and.returnValue(reply({}));
    TestBed.configureTestingModule({
      providers: [
        { provide: OFFLINE_CACHE_ENABLED, useValue: enabled },
        { provide: OFFLINE_DATABASE_NAME, useValue: dbName },
        { provide: AUTH_TOKEN_PROVIDER, useValue: { getToken: () => `x.${btoa(JSON.stringify({ sub: user }))}.y` } },
        {
          provide: SessionContextService,
          useValue: { context: () => (orgId ? { type: 'organization', orgId } : { type: 'personal' }) },
        },
        { provide: TripsService, useValue: trips },
        { provide: UploadService, useValue: upload },
        { provide: OfflineStore, useValue: { markOutdated: () => undefined } },
        { provide: ToastController, useValue: { create: async () => ({ present: async () => undefined }) } },
        { provide: TranslocoService, useValue: { translate: (key: string) => key } },
        { provide: DuplicateExpensePromptService, useValue: { parse: () => null, showMerged: async () => undefined } },
      ],
    });
    store = TestBed.inject(OutboxStore);
    await store.load();
    for (const i of store.items()) await store.remove(i.clientId);
    service = TestBed.inject(TripOutboxService);
    // The start-up run, on an empty outbox.
    TestBed.tick();
    await service.kick();
  }

  beforeEach(async () => {
    dbName = newOfflineTestDb();
    user = 1;
    orgId = null;
    await setup();
  });

  afterEach(async () => {
    TestBed.resetTestingModule();
    await deleteOfflineTestDb(dbName);
  });

  const add = (clientId: string, changes: Partial<OutboxItem> = {}) =>
    store.add({
      clientId,
      userId: '1',
      context: 'p',
      tripId: 7,
      kind: 'moment',
      payload: { text: clientId },
      photos: [],
      createdAt: Number(clientId.slice(1)),
      state: 'pending',
      ...changes,
    });

  const sentIds = () => trips.addMoment.calls.allArgs().map(([, body]) => (body as { client_id?: string }).client_id);

  it('repeats a create with the same client_id and removes it once it arrived', async () => {
    await add('c1');
    trips.addMoment.and.returnValues(fail(0), reply({ id: 50 }));

    await service.kick();
    expect(store.items()[0].state).toBe('pending');
    await service.kick();

    expect(sentIds()).toEqual(['c1', 'c1']);
    expect(store.items()).toEqual([]);
    expect(trips.notifyChanged).toHaveBeenCalled();
  });

  it('never runs twice at once', async () => {
    await add('c1');
    const answer = new Subject<never>();
    trips.addMoment.and.returnValue(answer as Observable<never>);

    const first = service.kick();
    const second = service.kick();
    expect(second).toBe(first);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(trips.addMoment).toHaveBeenCalledTimes(1);

    answer.next({ id: 1 } as never);
    answer.complete();
    await first;
    expect(trips.addMoment).toHaveBeenCalledTimes(1);
    expect(store.items()).toEqual([]);
  });

  it('marks a refused item and goes on with the next one', async () => {
    await add('c1');
    await add('c2');
    trips.addMoment.and.returnValues(fail(404), reply({ id: 51 }));

    await service.kick();

    expect(sentIds()).toEqual(['c1', 'c2']);
    expect(store.items().map(i => [i.clientId, i.state, i.errorStatus])).toEqual([['c1', 'attention', 404]]);
  });

  for (const [status, code] of [[0], [503], [408], [429], [401], [403, 'LEGAL_ACCEPTANCE_REQUIRED']] as [number, string?][]) {
    it(`keeps an item waiting after ${status} ${code ?? ''}`, async () => {
      await add('c1');
      trips.addMoment.and.returnValue(fail(status, code));
      await service.kick();
      expect(store.items()[0].state).toBe('pending');
    });
  }

  it('does not take an empty completion for a success', async () => {
    await add('c1');
    trips.addMoment.and.returnValue(EMPTY);
    await service.kick();
    expect(store.items()[0]).toEqual(jasmine.objectContaining({ state: 'attention', errorCode: 'FEATURE_DISABLED' }));
  });

  it('repeats only the confirmation once a photo itself got through', async () => {
    const photo = { id: 'p', blob: new Blob(['x']), name: 'a.jpg', type: 'image/jpeg' };
    await add('c1', { photos: [photo] });
    upload.confirmUpload.and.returnValues(fail(0), reply({}));

    await service.kick();
    expect(store.items()[0].serverId).toBe(50);
    expect(store.items()[0].photos[0].fileId).toBe(9);
    await service.kick();

    expect(trips.addMoment).toHaveBeenCalledTimes(1);
    expect(upload.requestUpload).toHaveBeenCalledTimes(1);
    expect(upload.putFile).toHaveBeenCalledTimes(1);
    expect(upload.confirmUpload).toHaveBeenCalledTimes(2);
    expect(store.items()).toEqual([]);
  });

  it('sends only the current user\'s and context\'s items', async () => {
    await add('c1', { userId: '2' });
    await add('c2', { context: 'o5' });
    await add('c3');

    await service.kick();
    expect(sentIds()).toEqual(['c3']);
    expect(service.mine()).toEqual([]);

    orgId = 5;
    await service.kick();
    expect(sentIds()).toEqual(['c3', 'c2']);
    expect(store.items().map(i => i.clientId)).toEqual(['c1']);
  });

  it('changes nothing on the web: no client_id, no outbox, the request as it is', async () => {
    await setup(false);
    const request$ = of(1);
    expect(service.newClientId()).toBeUndefined();
    expect(service.firstTry(request$)).toBe(request$);
    expect(
      await service.queue({ clientId: 'c1', scope: service.scope(), tripId: 7, kind: 'moment', payload: {} as never, photos: [] }),
    ).toBeFalse();
    expect(store.items()).toEqual([]);
  });
});
