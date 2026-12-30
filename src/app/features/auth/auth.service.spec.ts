import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { provideStore } from '@ngxs/store';
import { AuthService, SESSION_CHECK_TIMEOUT_MS, SessionStatus } from './auth.service';
import { fakeToken } from './auth.testing';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

describe('AuthService session check', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let status: SessionStatus | undefined;

  const profile = { email: 'a@b.c', must_change_password: false } as any;
  const me = () => http.expectOne((req) => req.url.endsWith('/auth/me'));
  const check = () => service.checkSessionStatus().subscribe((result) => (status = result));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideStore([])],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    status = undefined;
  });

  afterEach(() => localStorage.clear());

  it('is authenticated when the server returns the profile', () => {
    check();
    me().flush(profile);

    expect(status).toBe('authenticated');
    expect(service.profile$.value).toEqual(profile);
  });

  it('is unauthenticated on a 401', () => {
    check();
    me().flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe('unauthenticated');
  });

  it('is unknown when offline or on a server error', () => {
    check();
    me().error(new ProgressEvent('error'));
    expect(status).toBe('unknown');

    check();
    me().flush(null, { status: 503, statusText: 'Unavailable' });
    expect(status).toBe('unknown');
  });

  it('is unknown when the server does not answer in time', () => {
    jasmine.clock().install();
    try {
      check();
      me();
      jasmine.clock().tick(SESSION_CHECK_TIMEOUT_MS + 1);
      expect(status).toBe('unknown');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('saves the profile on native only, and drops it when the session is cleared', async () => {
    const native = spyOn(Capacitor, 'isNativePlatform').and.returnValue(false);
    await service.saveToken(fakeToken());
    check();
    me().flush(profile);
    expect(localStorage.getItem('hau.profile')).toBeNull();

    native.and.returnValue(true);
    check();
    me().flush(profile);
    expect(JSON.parse(localStorage.getItem('hau.profile')!)).toEqual({ sub: 'u1', profile });

    await service.clearLocalAuth();
    expect(localStorage.getItem('hau.profile')).toBeNull();
  });

  it('wipes the saved offline copy when the session ends or changes account, not on a plain check', async () => {
    const clear = spyOn(TestBed.inject(OfflineStore), 'clear').and.resolveTo();
    check();
    me().flush({ ...profile, id: 1 });
    expect(clear).not.toHaveBeenCalled();

    check();
    me().flush({ ...profile, id: 2 });
    expect(clear).toHaveBeenCalledTimes(1);

    await service.startSession(fakeToken());
    await service.clearLocalAuth();
    expect(clear).toHaveBeenCalledTimes(3);
  });
});
