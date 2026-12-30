import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AUTH_SESSION_PROVIDER } from '../session/auth-session-provider';
import { USER_PREFERENCES_PROVIDER, UserPreferencesProvider } from '../user-preferences-provider';
import { DefaultCurrencyService } from './default-currency.service';

describe('DefaultCurrencyService', () => {
  let loggedIn: BehaviorSubject<boolean>;
  let settings: jasmine.SpyObj<UserPreferencesProvider>;
  let service: DefaultCurrencyService;

  beforeEach(() => {
    loggedIn = new BehaviorSubject<boolean>(false);
    settings = jasmine.createSpyObj<UserPreferencesProvider>('preferences', ['getSettings', 'updateSettings']);
    settings.getSettings.and.returnValue(of({ currency: 'eur', language: 'en' }));
    TestBed.configureTestingModule({
      providers: [
        { provide: AUTH_SESSION_PROVIDER, useValue: { isLoggedIn$: loggedIn } },
        { provide: USER_PREFERENCES_PROVIDER, useValue: settings },
      ],
    });
    service = TestBed.inject(DefaultCurrencyService);
  });

  afterEach(() => loggedIn.complete());

  it('loads the preference on login, uses it for new amounts and clears it on logout', () => {
    service.start();
    expect(settings.getSettings).not.toHaveBeenCalled();
    loggedIn.next(true);
    expect(service.preferredCurrency).toBe('EUR');
    expect(service.defaultCurrency).toBe('EUR');
    loggedIn.next(true);
    expect(settings.getSettings).toHaveBeenCalledTimes(1);
    loggedIn.next(false);
    expect(service.preferredCurrency).toBeNull();
    expect(service.defaultCurrency).toBe(service.detectedCurrency);
  });

  it('keeps Automatic when settings are unavailable, and retries on a new login', () => {
    settings.getSettings.and.returnValue(throwError(() => new Error('offline')));
    loggedIn.next(true);
    service.start();
    expect(service.preferredCurrency).toBeNull();
    loggedIn.next(false);
    settings.getSettings.and.returnValue(of({ currency: 'USD', language: 'en' }));
    loggedIn.next(true);
    expect(service.preferredCurrency).toBe('USD');
    expect(settings.getSettings).toHaveBeenCalledTimes(2);
  });
});
