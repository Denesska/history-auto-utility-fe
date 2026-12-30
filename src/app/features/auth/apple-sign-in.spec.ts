import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Capacitor } from '@capacitor/core';
import { Store } from '@ngxs/store';
import { firstValueFrom } from 'rxjs';
import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import { APPLE_SIGN_IN, AppleSignInPlugin } from './apple-sign-in.plugin';
import { appleErrorKey } from './apple-auth.util';
import { AuthService } from './auth.service';
import { provideRouter } from '@angular/router';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

describe('Sign in with Apple', () => {
  let service: AuthService;
  let http: HttpTestingController;
  let plugin: jasmine.SpyObj<AppleSignInPlugin>;

  beforeEach(() => {
    plugin = jasmine.createSpyObj<AppleSignInPlugin>('AppleSignIn', ['authorize']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OfflineStore, useValue: jasmine.createSpyObj('OfflineStore', { clear: Promise.resolve() }) },
        { provide: APPLE_SIGN_IN, useValue: plugin },
        { provide: Store, useValue: jasmine.createSpyObj('Store', ['dispatch']) },
        { provide: NavigationHistoryService, useValue: jasmine.createSpyObj('NavigationHistoryService', ['clear']) },
      ],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    window.localStorage.removeItem('hau_apple_name');
  });

  const on = (platform: string, pluginAvailable = true) => {
    spyOn(Capacitor, 'getPlatform').and.returnValue(platform);
    spyOn(Capacitor, 'isPluginAvailable').and.returnValue(pluginAvailable);
  };
  const tick = () => new Promise(resolve => setTimeout(resolve));
  const status = () => http.expectOne(r => r.url.endsWith('/auth/apple/status'));

  async function mode(body: object) {
    const result = firstValueFrom(service.appleSignInMode());
    status().flush(body);
    return result;
  }

  it('uses the browser flow on web and Android, only if the server has it', async () => {
    on('android');
    expect(await mode({ native: true, web: true })).toBe('web');
    expect(await mode({ native: true, web: false })).toBeNull();
  });

  it('uses the system sheet on iOS and never the browser flow', async () => {
    on('ios');
    expect(await mode({ native: true, web: false })).toBe('native');
    expect(await mode({ native: false, web: true })).toBeNull();
  });

  it('hides the button for an iOS build without the plugin, and when the server has no endpoint', async () => {
    on('ios', false);
    expect(await firstValueFrom(service.appleSignInMode())).toBeNull();
    http.expectNone(r => r.url.endsWith('/auth/apple/status'));
    (Capacitor.getPlatform as jasmine.Spy).and.returnValue('web');
    const result = firstValueFrom(service.appleSignInMode());
    status().flush('nope', { status: 404, statusText: 'Not Found' });
    expect(await result).toBeNull();
  });


  it('treats a dismissed sheet as a cancel, not an error', async () => {
    plugin.authorize.and.rejectWith({ code: 'CANCELED' });
    const result = service.loginWithAppleNative();
    http.expectOne(r => r.url.endsWith('/auth/apple/challenge')).flush({ nonce: 'n', challenge: 'c' });
    expect(await result).toBe('cancelled');
    http.expectNone(r => r.url.endsWith('/auth/apple/native'));
  });

  it('keeps the name of the first authorization until the server accepted it', async () => {
    const saved = spyOn(service, 'saveToken').and.resolveTo();
    const nativeCall = () => http.expectOne(r => r.url.endsWith('/auth/apple/native'));

    plugin.authorize.and.resolveTo({ identityToken: 't1', authorizationCode: 'a', givenName: 'Ana' });
    const first = service.loginWithAppleNative();
    http.expectOne(r => r.url.endsWith('/auth/apple/challenge')).flush({ nonce: 'n', challenge: 'c' });
    await tick();
    nativeCall().flush({}, { status: 500, statusText: 'Server Error' });
    await expectAsync(first).toBeRejected();

    // Apple sends no name the second time.
    plugin.authorize.and.resolveTo({ identityToken: 't2' });
    const second = service.loginWithAppleNative('business');
    http.expectOne(r => r.url.endsWith('/auth/apple/challenge')).flush({ nonce: 'n2', challenge: 'c2' });
    await tick();
    const request = nativeCall();
    expect(plugin.authorize).toHaveBeenCalledWith({ nonce: 'n2' });
    expect(request.request.body).toEqual(jasmine.objectContaining({ identityToken: 't2', challenge: 'c2', context: 'business', givenName: 'Ana' }));
    request.flush({ accessToken: 'access', ctx: { type: 'business', orgId: null } });
    expect(await second).toBe('signed-in');
    expect(saved).toHaveBeenCalledWith('access');
    // Same as the Google and local sign-ins: another account's saved copies are wiped.
    expect(TestBed.inject(OfflineStore).clear).toHaveBeenCalled();
    expect(window.localStorage.getItem('hau_apple_name')).toBeNull();
  });

  it('knows only its own error codes', () => {
    expect(appleErrorKey('apple_failed')).toBe('auth.apple.errors.failed');
    expect(appleErrorKey('<script>')).toBeNull();
    expect(appleErrorKey(null)).toBeNull();
  });
});
