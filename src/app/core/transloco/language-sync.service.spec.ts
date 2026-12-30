import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { BehaviorSubject, of } from 'rxjs';
import { AUTH_SESSION_PROVIDER } from '../session/auth-session-provider';
import { USER_PREFERENCES_PROVIDER, UserPreferencesProvider } from '../user-preferences-provider';
import { LanguageSyncService } from './language-sync.service';
import { LANGUAGE_STORAGE_KEY } from './transloco-http-loader.service';

describe('LanguageSyncService', () => {
  let loggedIn: BehaviorSubject<boolean>;
  let settings: jasmine.SpyObj<UserPreferencesProvider>;
  let service: LanguageSyncService;
  let previousLanguage: string | null;

  beforeEach(() => {
    previousLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    loggedIn = new BehaviorSubject<boolean>(false);
    settings = jasmine.createSpyObj<UserPreferencesProvider>('preferences', ['getSettings', 'updateSettings']);
    settings.getSettings.and.returnValue(of({ currency: null, language: 'en' }));
    settings.updateSettings.and.returnValue(of({ currency: null, language: 'ro' }));
    TestBed.configureTestingModule({
      providers: [
        { provide: AUTH_SESSION_PROVIDER, useValue: { isLoggedIn$: loggedIn } },
        { provide: USER_PREFERENCES_PROVIDER, useValue: settings },
        { provide: TranslocoService, useValue: { getActiveLang: () => 'ro' } },
      ],
    });
    service = TestBed.inject(LanguageSyncService);
  });

  afterEach(() => {
    loggedIn.complete();
    if (previousLanguage === null) localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    else localStorage.setItem(LANGUAGE_STORAGE_KEY, previousLanguage);
  });

  it('syncs the device language when a session exists and the backend differs', () => {
    service.start();
    expect(settings.getSettings).not.toHaveBeenCalled();
    loggedIn.next(true);
    expect(settings.getSettings).toHaveBeenCalledTimes(1);
    expect(settings.updateSettings).toHaveBeenCalledOnceWith({ language: 'ro' });
  });

  it('does not overwrite an explicitly selected language', () => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
    loggedIn.next(true);
    service.start();
    expect(settings.getSettings).not.toHaveBeenCalled();
    expect(settings.updateSettings).not.toHaveBeenCalled();
  });

  it('does not write unchanged preferences', () => {
    settings.getSettings.and.returnValue(of({ currency: null, language: 'ro' }));
    loggedIn.next(true);
    service.start();
    expect(settings.getSettings).toHaveBeenCalledTimes(1);
    expect(settings.updateSettings).not.toHaveBeenCalled();
  });
});
