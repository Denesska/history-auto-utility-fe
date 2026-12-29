import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { provideStore } from '@ngxs/store';
import { firstValueFrom, Observable } from 'rxjs';
import { authGuard, loginRedirectGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { fakeToken } from './auth.testing';

describe('authGuard', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let native: jasmine.Spy;

  const profile = { email: 'a@b.c', must_change_password: false } as any;
  const me = (req: { url: string }) => req.url.endsWith('/auth/me');
  const run = () =>
    TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/main/cars' } as RouterStateSnapshot),
    ) as true | UrlTree | Observable<true | UrlTree>;
  const serialize = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideStore([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    native = spyOn(Capacitor, 'isNativePlatform').and.returnValue(true);
  });

  afterEach(async () => {
    await auth.clearLocalAuth();
    localStorage.clear();
  });

  it('native with a saved profile passes at once and revalidates in the background', async () => {
    await auth.saveToken(fakeToken());
    auth.profile$.next(profile);

    expect(run()).toBeTrue();
    http.expectOne(me).error(new ProgressEvent('error'));
    expect(auth.hasToken()).toBeTrue();

    // Not asked again right away.
    expect(run()).toBeTrue();
    http.expectNone(me);
  });

  it('native with a saved profile keeps its gates offline', async () => {
    await auth.saveToken(fakeToken());
    auth.profile$.next({ ...profile, must_change_password: true });

    expect(serialize(run())).toContain('/auth/change-password');
    http.expectOne(me).error(new ProgressEvent('error'));
  });

  it('native without a profile lets the user through when the server cannot be reached', async () => {
    await auth.saveToken(fakeToken({ sub: 'u1', ctx: { type: 'personal' } }));

    const result = firstValueFrom(run() as Observable<true | UrlTree>);
    http.expectOne(me).error(new ProgressEvent('error'));

    expect(await result).toBeTrue();
  });

  it('native without a token goes to login without asking the server', () => {
    expect(serialize(run())).toContain('/auth/login');
    http.expectNone(me);
  });

  it('web offline without a profile goes to login with a notice and the return address', async () => {
    native.and.returnValue(false);

    const result = firstValueFrom(run() as Observable<true | UrlTree>);
    http.expectOne(me).error(new ProgressEvent('error'));

    const url = serialize(await result);
    expect(url).toContain('offline=1');
    expect(url).toContain('returnUrl=%2Fmain%2Fcars');
  });

  it('never shows login to a native user with a stored session', async () => {
    const guard = () =>
      TestBed.runInInjectionContext(() => loginRedirectGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));

    expect(guard()).toBeTrue();
    await auth.saveToken(fakeToken());
    expect(serialize(guard())).toBe('/main');
  });
});
