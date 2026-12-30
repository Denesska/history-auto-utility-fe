import { HttpBackend, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';
import { AppUpdateAvailability } from '@capawesome/capacitor-app-update';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { DeviceContextService } from '../device/device-context.service';
import { environment } from '../../../environments/environment';
import { APP_UPDATE_CLIENT_INFO, APP_UPDATE_PLUGIN, AppUpdateService, ServerAnswer } from './app-update.service';

interface FakeAlert {
  options: any;
  dismissed: boolean;
  dismiss(): Promise<boolean>;
}

describe('AppUpdateService', () => {
  let alerts: FakeAlert[];
  let storeAvailability: AppUpdateAvailability | 'error';
  let openAppStore: jasmine.Spy;
  let getAppUpdateInfo: jasmine.Spy;
  let warn: jasmine.Spy;
  let previousSnooze: string | null;
  const client = { version: '0.6.6', build: 7 };
  let service: AppUpdateService;
  let http: HttpTestingController;

  const answer = (over: Partial<ServerAnswer> = {}): ServerAnswer => ({
    status: 'up-to-date',
    latestVersion: '0.7.0',
    latestBuild: 8,
    remindAt: null,
    ...over,
  });
  const open = () => alerts.filter(a => !a.dismissed);
  const titles = () => open().map(a => a.options.header);
  const tick = () => new Promise(resolve => setTimeout(resolve));

  /** Runs one check, answering the backend request with `server` (null = it fails). */
  async function run(check: () => Promise<void>, server: ServerAnswer | null): Promise<any> {
    const done = check();
    await tick();
    const request = http.expectOne({ method: 'POST', url: environment.apiUrl + '/version/check' });
    expect(request.request.body).toEqual(jasmine.objectContaining({ platform: 'android', ...client }));
    if (server) request.flush(server);
    else request.error(new ProgressEvent('offline'));
    await done;
    return request.request.body;
  }
  const startup = (server: ServerAnswer | null) => run(() => service.check(), server);

  beforeEach(() => {
    previousSnooze = localStorage.getItem('hau.appUpdate.snooze');
    localStorage.removeItem('hau.appUpdate.snooze');
    alerts = [];
    storeAvailability = AppUpdateAvailability.UPDATE_NOT_AVAILABLE;
    openAppStore = jasmine.createSpy('openAppStore').and.resolveTo();
    getAppUpdateInfo = jasmine.createSpy('getAppUpdateInfo').and.callFake(async () => {
      if (storeAvailability === 'error') throw new Error('Install not allowed');
      return { updateAvailability: storeAvailability, availableVersionCode: '9' };
    });
    warn = spyOn(console, 'warn');
    const alertCtrl = {
      create: async (options: any) => {
        let resolveDismiss!: () => void;
        const dismissed = new Promise<void>(resolve => (resolveDismiss = resolve));
        const alert: FakeAlert = {
          options,
          dismissed: false,
          dismiss: async () => {
            alert.dismissed = true;
            resolveDismiss();
            return true;
          },
        };
        alerts.push(alert);
        return { present: async () => undefined, dismiss: alert.dismiss, onDidDismiss: () => dismissed };
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: APP_UPDATE_CLIENT_INFO, useValue: () => Promise.resolve(client) },
        { provide: DeviceContextService, useValue: { isNative: true, platform: 'android' } },
        { provide: AlertController, useValue: alertCtrl },
        { provide: TranslocoService, useValue: { selectTranslate: (key: string) => of(key) } },
        {
          provide: APP_UPDATE_PLUGIN,
          useValue: {
            getAppUpdateInfo,
            openAppStore,
          },
        },
      ],
    });
    service = TestBed.inject(AppUpdateService);
    http = TestBed.inject(HttpTestingController);
    // The test backend handles every HTTP request; no production API is contacted.
    expect(TestBed.inject(HttpBackend) as unknown).toBe(http);
  });

  afterEach(async () => {
    http.verify();
    for (const alert of open()) await alert.dismiss();
    if (previousSnooze === null) localStorage.removeItem('hau.appUpdate.snooze');
    else localStorage.setItem('hau.appUpdate.snooze', previousSnooze);
  });

  it('shows nothing when both say up to date', async () => {
    await startup(answer());
    expect(open()).toEqual([]);
  });

  it('shows the screen on the backend answer even when the store query fails, and reports the failure', async () => {
    storeAvailability = 'error';

    const body = await startup(answer({ status: 'available' }));

    expect(titles()).toEqual(['appUpdate.title']);
    expect(body).toEqual(jasmine.objectContaining({ platform: 'android', store: 'error', storeError: 'Install not allowed' }));
  });

  it('shows the screen on the store answer when the backend is unreachable', async () => {
    storeAvailability = AppUpdateAvailability.UPDATE_AVAILABLE;
    await startup(null);
    expect(titles()).toEqual(['appUpdate.title']);
    expect(warn).toHaveBeenCalledWith('[app-update] server check failed', jasmine.objectContaining({ status: 0 }));
  });

  it('never blocks when the check fails', async () => {
    storeAvailability = 'error';
    await startup(null);
    expect(open()).toEqual([]);
  });

  it('blocks a required update and stays after opening the store or losing the connection', async () => {
    await startup(answer({ status: 'required' }));
    const [alert] = open();

    expect(alert.options.backdropDismiss).toBeFalse();
    expect(alert.options.buttons.length).toBe(1);
    expect(alert.options.buttons[0].handler()).toBeFalse();
    expect(openAppStore).toHaveBeenCalled();

    await startup(null);
    expect(titles()).toEqual(['appUpdate.requiredTitle']);
  });

  it('lifts the block once the backend stops requiring it', async () => {
    await startup(answer({ status: 'required' }));
    await startup(answer());
    expect(open()).toEqual([]);
  });

  it('respects "Later" until an admin reminds again', async () => {
    const available = answer({ status: 'available' });
    await startup(available);
    open()[0].options.buttons[0].handler();
    await open()[0].dismiss();

    await startup(available);
    expect(open()).toEqual([]);

    await startup({ ...available, remindAt: new Date(Date.now() + 1000).toISOString() });
    expect(titles()).toEqual(['appUpdate.title']);
  });

  it('ignores "Later" for a newer release and after a reminder push', async () => {
    localStorage.setItem('hau.appUpdate.snooze', JSON.stringify({ server: '0.7.0+8', at: Date.now(), until: Date.now() + 60_000 }));

    await startup(answer({ status: 'available', latestBuild: 9 }));
    expect(titles()).toEqual(['appUpdate.title']);
    await startup(answer());

    await run(() => service.checkAfterReminder(), answer({ status: 'available' }));
    expect(titles()).toEqual(['appUpdate.title']);
  });

  it('asks again on resume after a failed check, not right after an answer', async () => {
    await run(() => service.checkThrottled(), null);
    await run(() => service.checkThrottled(), answer());

    await service.checkThrottled();
    http.expectNone(r => r.url.endsWith('/version/check'));
    expect(getAppUpdateInfo).toHaveBeenCalledTimes(2);
    expect(open()).toEqual([]);
    expect(warn).toHaveBeenCalledWith('[app-update] server check failed', jasmine.objectContaining({ status: 0 }));
  });
});
