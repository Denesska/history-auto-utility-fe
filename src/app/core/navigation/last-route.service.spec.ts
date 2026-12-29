import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LAST_ROUTE_MAX_AGE_MS, LastRouteService } from './last-route.service';

describe('LastRouteService', () => {
  let service: LastRouteService;
  let user: string | null;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    service = TestBed.inject(LastRouteService);
    user = 'u1';
    service.start(() => user);
  });

  afterEach(() => localStorage.clear());

  it('reopens the last app page without its query parameters', () => {
    service.record('/main/trips/5?create=1&token=abc#x');

    expect(service.read('u1')).toBe('/main/trips/5');
  });

  it('never saves auth, legal, import or admin pages', () => {
    service.record('/main/cars');
    for (const url of ['/auth/login', '/legal/privacy', '/main/maintenance/import', '/main/admin']) {
      service.record(url);
    }

    expect(service.read('u1')).toBe('/main/cars');
  });

  it('forgets a page left more than a day ago', () => {
    service.record('/main/cars');
    spyOn(Date, 'now').and.returnValue(new Date().getTime() + LAST_ROUTE_MAX_AGE_MS + 1);

    expect(service.read('u1')).toBeNull();
  });

  it('belongs to one user and can be cleared', () => {
    service.record('/main/cars');
    expect(service.read('u2')).toBeNull();

    service.clear();
    expect(service.read('u1')).toBeNull();
  });

  it('records nothing while nobody is signed in', () => {
    user = null;
    service.record('/main/cars');

    expect(service.read('u1')).toBeNull();
  });
});
