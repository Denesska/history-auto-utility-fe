import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';
import { AppUpdateAvailability } from '@capawesome/capacitor-app-update';
import { TranslocoService } from '@jsverse/transloco';
import { of } from 'rxjs';
import { DeviceContextService } from '../device/device-context.service';
import { APP_UPDATE_PLUGIN, AppUpdateService, ServerAnswer } from './app-update.service';

interface FakeAlert {
  options: any;
  dismissed: boolean;
}

describe('AppUpdateService', () => {
  let alerts: FakeAlert[];
  let storeAvailability: AppUpdateAvailability | 'error';
  let openAppStore: jasmine.Spy;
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
    const request = http.expectOne(r => r.url.endsWith('/version/check'));
    if (server) request.flush(server);
    else request.error(new ProgressEvent('offline'));
    await done;
    return request.request.body;
  }
  const startup = (server: ServerAnswer | null) => run(() => service.check(), server);

  beforeEach(() => {
    localStorage.removeItem('hau.appUpdate.snooze');
    alerts = [];
    storeAvailability = AppUpdateAvailability.UPDATE_NOT_AVAILABLE;
    openAppStore = jasmine.createSpy('openAppStore').and.resolveTo();
    const alertCtrl = {
      create: async (options: any) => {
        const alert: FakeAlert = { options, dismissed: false };
        alerts.push(alert);
        return {
          present: async () => undefined,
          dismiss: async () => (alert.dismissed = true),
          onDidDismiss: () => new Promise(() => undefined),
        };
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DeviceContextService, useValue: { isNative: true, platform: 'android' } },
        { provide: AlertController, useValue: alertCtrl },
        { provide: TranslocoService, useValue: { selectTranslate: (key: string) => of(key) } },
        {
          provide: APP_UPDATE_PLUGIN,
          useValue: {
            getAppUpdateInfo: async () => {
              if (storeAvailability === 'error') throw new Error('Install not allowed');
              return { updateAvailability: storeAvailability, availableVersionCode: '9' };
            },
            openAppStore,
          },
        },
      ],
    });
    service = TestBed.inject(AppUpdateService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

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
    open()[0].dismissed = true;
    (service as any).alert = null;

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
  });
});
