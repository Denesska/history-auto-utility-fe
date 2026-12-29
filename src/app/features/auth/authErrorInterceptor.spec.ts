import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideStore } from '@ngxs/store';
import { AuthService, REFRESH_TIMEOUT_MS } from './auth.service';
import { authErrorInterceptor } from './authErrorInterceptor';
import { fakeToken } from './auth.testing';

describe('authErrorInterceptor', () => {
  let auth: AuthService;
  let client: HttpClient;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let errors: any[];

  const unauthorized = { status: 401, statusText: 'Unauthorized' };
  const refresh = () => http.expectOne((req) => req.url.endsWith('/auth/refresh'));
  const logouts = () => http.match((req) => req.url.endsWith('/auth/logout'));
  const get = (url: string) => client.get(url).subscribe({ error: (error) => errors.push(error) });

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        provideStore([]),
      ],
    });
    auth = TestBed.inject(AuthService);
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    errors = [];
    await auth.saveToken(fakeToken());
  });

  afterEach(async () => {
    await auth.clearLocalAuth();
    localStorage.clear();
  });

  it('keeps the session when the refresh fails without an answer', () => {
    get('/x');
    http.expectOne('/x').flush(null, unauthorized);
    refresh().error(new ProgressEvent('error'));

    expect(auth.hasToken()).toBeTrue();
    expect(logouts().length).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
    expect(errors[0].status).toBe(0);
  });

  it('keeps the session when the refresh gets a server error or times out', () => {
    get('/x');
    http.expectOne('/x').flush(null, unauthorized);
    refresh().flush(null, { status: 502, statusText: 'Bad gateway' });
    expect(auth.hasToken()).toBeTrue();

    jasmine.clock().install();
    try {
      get('/y');
      http.expectOne('/y').flush(null, unauthorized);
      const pending = refresh();
      jasmine.clock().tick(REFRESH_TIMEOUT_MS + 1);
      expect(pending.cancelled).toBeTrue();
      expect(errors.length).toBe(2);
    } finally {
      jasmine.clock().uninstall();
    }
    expect(auth.hasToken()).toBeTrue();

    // The shared refresh is not stuck: the next 401 starts a new one.
    get('/z');
    http.expectOne('/z').flush(null, unauthorized);
    refresh().error(new ProgressEvent('error'));
  });

  it('ends the session once when the server rejects the refresh, clearing the token at once', () => {
    get('/x');
    get('/y');
    http.expectOne('/x').flush(null, unauthorized);
    http.expectOne('/y').flush(null, unauthorized);
    refresh().flush(null, unauthorized);

    expect(auth.hasToken()).toBeFalse();
    expect(logouts().length).toBe(1);
    expect(navigate).toHaveBeenCalled();
    expect(errors.map((error) => error.status)).toEqual([401, 401]);
  });
});
