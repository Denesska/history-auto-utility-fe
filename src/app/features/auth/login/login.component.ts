import {
  Component,
  computed,
  DestroyRef,
  inject,
  ElementRef,
  OnInit,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AppleSignInMode, AuthService, LoginTab } from '@hau/features/auth/auth.service';
import { appleErrorKey } from '@hau/features/auth/apple-auth.util';
import { AUTH_ROUTES } from '@hau/features/auth/auth.routes.const';
import { environment } from '../../../../environments/environment';
import { LEGAL_ROUTES } from '@hau/features/legal';
import { filter } from 'rxjs';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import { FormFieldComponent } from '@hau/shared/component/form-field/form-field.component';
import { revealInvalidFields } from '@hau/shared/utils/form-validation';
import { IonIcon, IonSpinner } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import {
  car,
  carOutline,
  shieldCheckmarkOutline,
  shieldOutline,
  lockClosedOutline,
  constructOutline,
  homeOutline,
  chevronForwardOutline,
  speedometerOutline,
  documentTextOutline,
  documentOutline,
  barChartOutline,
  warningOutline,
  businessOutline,
  personOutline,
  chevronDownOutline,
} from 'ionicons/icons';

// Login error codes of the Apple server endpoints -> the `?error=` values of the redirect flow.
const APPLE_API_ERRORS: Record<string, string> = {
  APPLE_EMAIL_REQUIRED: 'apple_email_required',
  APPLE_EMAIL_UNVERIFIED: 'apple_email_unverified',
  APPLE_ACCOUNT_CONFLICT: 'apple_account_conflict',
  ACCOUNT_DISABLED: 'account_disabled',
  COMPANY_ACCOUNT_PERSONAL_LOGIN: 'company_account_personal_login',
};

/** Longest a sign-in button stays blocked when nothing says the sign-in browser was closed. */
export const GOOGLE_BUSY_MS = 15000;

@Component({
  selector: 'hau-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonIcon, IonSpinner, TranslocoPipe, RouterLink, FormFieldComponent],
})
export class LoginComponent implements OnInit {
  readonly legalRoutes = LEGAL_ROUTES;
  readonly showBusiness = environment.showBusiness;

  private readonly usernameKey = 'hau_business_username';
  // Retired: the Business login used to remember a company code; removed on load.
  private readonly legacyCompanyCodeKey = 'hau_business_company_code';

  // Personal | Business tab; last used one is remembered in localStorage.
  readonly tab = signal<LoginTab>('personal');
  // Translation key of an informational message shown above the form (e.g. redirected from personal login).
  readonly noticeKey = signal<string | null>(null);
  /** A browser sign-in (Google, or Apple on web/Android) is being started; a second press would open the browser again. */
  readonly googleBusy = signal(false);
  private googleBusyTimer: ReturnType<typeof setTimeout> | null = null;
  /** Web only: where to go on retry, when the auth guard sent us here because the server could not be reached. */
  readonly offlineReturnUrl = signal<string | null>(null);
  private readonly moreContent =
    viewChild<ElementRef<HTMLElement>>('moreContent');

  // Company-issued username+password login (Business tab) for employee/driver
  // accounts the company created directly (no Google identity).
  readonly rememberUsername = signal(false);
  readonly localEmail = signal('');
  readonly localPassword = signal('');
  readonly localBusy = signal(false);
  /** Flips on the first Sign in press: empty required fields then show their error. */
  readonly localSubmitAttempted = signal(false);
  readonly localEmailError = computed(() =>
    this.localSubmitAttempted() && !this.localEmail().trim() ? 'shared.formField.errors.required' : null,
  );
  readonly localPasswordError = computed(() =>
    this.localSubmitAttempted() && !this.localPassword() ? 'shared.formField.errors.required' : null,
  );
  // Sign in with Apple: null (button hidden) until the server says it is set up for this platform.
  readonly appleMode = signal<AppleSignInMode | null>(null);
  readonly appleBusy = signal(false);
  readonly appleError = signal<string | null>(null);

  private readonly elRef = inject(ElementRef);
  readonly localError = signal<string | null>(null);

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private destroyRef: DestroyRef,
  ) {
    addIcons({
      car,
      carOutline,
      shieldCheckmarkOutline,
      shieldOutline,
      lockClosedOutline,
      constructOutline,
      homeOutline,
      chevronForwardOutline,
      speedometerOutline,
      documentTextOutline,
      documentOutline,
      barChartOutline,
      warningOutline,
      businessOutline,
      personOutline,
      chevronDownOutline,
    });
  }

  ngOnInit(): void {
    this.tab.set(this.authService.getLoginTab());
    try {
      const saved = window.localStorage.getItem(this.usernameKey);
      if (saved) {
        this.localEmail.set(saved);
        this.rememberUsername.set(true);
      }
      window.localStorage.removeItem(this.legacyCompanyCodeKey);
    } catch {
      // localStorage unavailable — nothing to prefill.
    }

    // A redirect sign-in can come back to a login screen that is already open (mobile apps).
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => this.showSignInError(params.get('error')));

    this.authService
      .appleSignInMode()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(mode => this.appleMode.set(mode));

    const query = this.route.snapshot.queryParamMap;
    if (query.get('offline')) {
      // Retry navigates to the page that was asked for; no automatic redirect to the start page meanwhile.
      this.offlineReturnUrl.set(query.get('returnUrl') || '/main');
    } else {
      this.authService.redirectToMainIfAuthenticated(this.router);
    }
    this.watchSignInBrowser();

    this.authService.isLoggedIn$
      .pipe(
        filter(loggedIn => loggedIn),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.authService.redirectToMainIfAuthenticated(this.router);
      });
  }

  loginWithGoogle() {
    if (this.googleBusy()) {
      return;
    }
    if (!navigator.onLine) {
      this.noticeKey.set('auth.login.offline');
      return;
    }
    this.appleError.set(null);
    this.noticeKey.set(null);
    this.setGoogleBusy(true);
    this.authService.loginWithGoogle(this.tab());
  }

  retryConnection(): void {
    const url = this.offlineReturnUrl();
    if (url) {
      void this.router.navigateByUrl(url);
    }
  }

  private setGoogleBusy(busy: boolean): void {
    if (this.googleBusyTimer) {
      clearTimeout(this.googleBusyTimer);
      this.googleBusyTimer = null;
    }
    this.googleBusy.set(busy);
    if (busy) {
      this.googleBusyTimer = setTimeout(() => this.setGoogleBusy(false), GOOGLE_BUSY_MS);
    }
  }

  /** Native: closing the sign-in browser unblocks the button right away. */
  private watchSignInBrowser(): void {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    const listener = Browser.addListener('browserFinished', () => this.setGoogleBusy(false));
    this.destroyRef.onDestroy(() => void listener.then((handle) => handle.remove()));
  }

  async loginWithApple(): Promise<void> {
    if (this.appleBusy() || this.googleBusy()) {
      return;
    }
    this.appleError.set(null);
    if (!navigator.onLine) {
      this.noticeKey.set('auth.login.offline');
      return;
    }
    this.noticeKey.set(null);

    if (this.appleMode() === 'web') {
      // On the web the page leaves; in the Android app the in-app browser opens over this screen.
      this.setGoogleBusy(true);
      this.authService.loginWithAppleRedirect(this.tab());
      return;
    }

    this.appleBusy.set(true);
    try {
      // On success the isLoggedIn$ subscription above moves on; cancelling shows nothing.
      await this.authService.loginWithAppleNative(this.tab());
    } catch (error) {
      const code = (error as { error?: { code?: string } })?.error?.code;
      this.showSignInError(APPLE_API_ERRORS[code ?? ''] ?? 'apple_failed');
    } finally {
      this.appleBusy.set(false);
    }
  }

  private showSignInError(error: string | null): void {
    // No parameter leaves the message alone: a logged-out screen is re-opened without it right after
    // loading (the session check answers 401 and the auth interceptor navigates to the login route).
    if (!error) {
      return;
    }
    // A company-managed account tried the Personal tab: explain and switch to Business.
    if (error === 'company_account_personal_login') {
      // Business UI hidden: see environment.showBusiness
      if (this.showBusiness) {
        this.selectTab('business');
        this.noticeKey.set('auth.login.companyAccountPersonalLogin');
      } else {
        this.noticeKey.set('auth.login.companyAccountUnavailable');
      }
      return;
    }
    this.appleError.set(appleErrorKey(error));
  }

  /** Mobile hint under the card: smooth-scroll to the marketing content. */
  scrollToMore(): void {
    this.moreContent()?.nativeElement.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  selectTab(tab: LoginTab): void {
    this.tab.set(tab);
    this.authService.setLoginTab(tab);
    this.noticeKey.set(null);
    this.appleError.set(null);
  }

  toggleRememberUsername(checked: boolean): void {
    this.rememberUsername.set(checked);
    if (!checked) {
      this.persistUsername(null);
    }
  }

  // Only the username is ever stored — never the password.
  private persistUsername(username: string | null): void {
    try {
      if (username) {
        window.localStorage.setItem(this.usernameKey, username);
      } else {
        window.localStorage.removeItem(this.usernameKey);
      }
    } catch {
      // Best-effort convenience only.
    }
  }

  // Bound to the native `(submit)` event, not `(ngSubmit)` — this component
  // never imports FormsModule (every field here is wired manually via
  // signals, no ngModel/ngForm), so `(ngSubmit)` silently never binds and
  // the browser falls back to a real HTML form submission: a GET to the
  // current URL with every named input serialized into the query string.
  // That's exactly what happened before this fix — the login/password ended
  // up in the address bar, browser history, and nginx's access log instead
  // of ever reaching `/auth/local-login`. preventDefault() here is what a
  // working `ngSubmit` binding would have done for free.
  submitLocalLogin(event?: Event): void {
    event?.preventDefault();
    const username = this.localEmail().trim();
    const password = this.localPassword();
    if (this.localBusy()) {
      return;
    }
    this.localSubmitAttempted.set(true);
    if (!revealInvalidFields(null, this.elRef, { extraInvalid: () => !username || !password })) {
      return;
    }

    this.localBusy.set(true);
    this.localError.set(null);
    this.noticeKey.set(null);
    this.persistUsername(this.rememberUsername() ? username : null);

    this.authService.loginLocal({ username }, password).subscribe({
      next: ({ mustChangePassword }) => {
        this.localBusy.set(false);
        if (mustChangePassword) {
          // The existing isLoggedIn$ subscription above would otherwise
          // redirect straight into /main (it has no concept of a forced
          // password change) — navigate explicitly here instead of
          // relying on it for this branch. For a normal local login
          // (mustChangePassword false) we deliberately do nothing: the
          // subscription already reacts to saveToken() setting
          // isLoggedIn$ true and calls redirectToMainIfAuthenticated,
          // so a second navigation call here would just duplicate it.
          void this.router.navigate([AUTH_ROUTES.changePassword.fullPath], {
            queryParams: { forced: true },
          });
        }
      },
      error: () => {
        this.localBusy.set(false);
        this.localError.set('auth.localLogin.invalidCredentials');
      },
    });
  }
}
