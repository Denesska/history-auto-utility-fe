import { NavigationHistoryService } from '@hau/core/navigation/navigation-history.service';
import {inject, Injectable} from '@angular/core';
import {BehaviorSubject, catchError, defer, filter, firstValueFrom, from, Observable, of, switchMap, take, tap, throwError, timeout} from 'rxjs';
import {environment} from '../../../environments/environment';
import {map} from 'rxjs/operators';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import { HAU_ROUTES } from '@hau/app.routes.const';
import { SessionContext, SessionContextService } from '@hau/core/session/session-context.service';
import type { AuthSessionProvider } from '@hau/core/session/auth-session-provider';
import { Store } from '@ngxs/store';
import { BootstrapActions } from '@hau/shared/state/bootstrap/bootstrap.actions';
import { SessionReset } from '@hau/core/session/session.actions';
import { APPLE_SIGN_IN, AppleAuthorization } from './apple-sign-in.plugin';
import { LastRouteService } from '@hau/core/navigation/last-route.service';
import { OfflineStore } from '@hau/core/offline/offline-store.service';

export type LoginTab = 'personal' | 'business';
export type LoginContext = LoginTab;

/** Outcome of asking the server about the session. Only a confirmed 401 is 'unauthenticated'; offline, timeouts and 5xx are 'unknown'. */
export type SessionStatus = 'authenticated' | 'unauthenticated' | 'unknown';

export const SESSION_CHECK_TIMEOUT_MS = 8000;
export const REFRESH_TIMEOUT_MS = 15000;
const REVALIDATE_EVERY_MS = 60_000;
const PROFILE_KEY = 'hau.profile';
/** How this device signs in with Apple: the iOS system sheet, or the browser redirect (web, Android). */
export type AppleSignInMode = 'native' | 'web';

/**
 * GDPR consent status, returned as `legal` on `UserProfile` (`GET /auth/me`) and
 * as the response of `POST /legal/accept` (`features/legal/legal-api.service.ts`).
 * `accepted*Version` is null the first time; `needsAcceptance` is true whenever
 * either accepted version doesn't match the current one (first acceptance, or a
 * republished document) — the authoritative flag the frontend gates on, never
 * re-derived client-side from the version strings.
 */
export interface LegalStatus {
    termsVersion: string;
    privacyVersion: string;
    acceptedTermsVersion: string | null;
    acceptedPrivacyVersion: string | null;
    acceptedAt: string | null;
    needsAcceptance: boolean;
}

export interface UserProfile {
    id: number;
    email: string;
    google_id?: string | null;
    must_change_password: boolean;
    is_company_managed: boolean;
    ctx?: SessionContext;
    legal?: LegalStatus;
}

@Injectable({
    providedIn: 'root'
})
export class AuthService implements AuthSessionProvider {
    private API_URL = environment.apiUrl;
    private tokenKey = 'jwt';
    // Secure storage (Keychain/Keystore) is async; this cache backs the
    // synchronous reads needed by the HTTP interceptor on every request.
    // Populated by init() before the app finishes bootstrapping.
    private cachedToken: string | null = null;
    public isLoggedIn$ = new BehaviorSubject<boolean>(false);

    // Cached /auth/me response. Populated by checkSession() (called by
    // authGuard on every navigation and by redirectToMainIfAuthenticated), and
    // by getProfile() on first access if nothing has populated it yet. Cleared
    // on logout so a different account never inherits a stale cached profile.
    public profile$ = new BehaviorSubject<UserProfile | null>(null);

    private isRefreshing = false;
    private refreshResult$ = new BehaviorSubject<boolean | null>(null);
    private refreshError: unknown = null;

    // Temporary diagnostic: unique per app process/instance, sent on every
    // request so backend logs can tell apart "same session" vs "app restarted".
    readonly instanceId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    private readonly sessionContext = inject(SessionContextService);
    private readonly store = inject(Store);
    private readonly navHistory = inject(NavigationHistoryService);
    private readonly appleSignIn = inject(APPLE_SIGN_IN);
    private readonly lastRoute = inject(LastRouteService);
    private readonly offlineStore = inject(OfflineStore);
    private readonly loginTabKey = 'hau_login_tab';
    // Apple sends the name once; kept until the server has created the account.
    private readonly appleNameKey = 'hau_apple_name';
    private lastSessionCheckAt = 0;

    constructor(private http: HttpClient) {
    }

    async init(): Promise<void> {
        try {
            const { value } = await SecureStoragePlugin.get({ key: this.tokenKey });
            this.cachedToken = value || null;
        } catch {
            this.cachedToken = null;
        }
        await this.seedDevTokenIfPresent();
        if (Capacitor.isNativePlatform()) {
            this.restoreSavedSession();
            this.lastRoute.start(() => this.userKey());
        }
        this.isLoggedIn$.next(this.hasToken());
    }

    /**
     * Native cold start: what the guards need is rebuilt from the device, so the
     * app can open without waiting for the network. The profile is used only if
     * it was saved for the user of the stored token; without one, the session
     * context comes from the token's `ctx` claim (the backend still enforces it).
     */
    private restoreSavedSession(): void {
        const claims = this.tokenClaims();
        if (!claims) {
            return;
        }
        const profile = this.readSavedProfile(claims.sub);
        if (profile) {
            this.profile$.next(profile);
        }
        this.sessionContext.set(profile?.ctx ?? claims.ctx);
    }

    private tokenClaims(): { sub?: string; ctx?: SessionContext } | null {
        const payload = this.cachedToken?.split('.')[1];
        if (!payload) {
            return null;
        }
        try {
            return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        } catch {
            return null;
        }
    }

    private userKey(): string | null {
        return this.tokenClaims()?.sub ?? null;
    }

    private readSavedProfile(sub: string | undefined): UserProfile | null {
        try {
            const saved = JSON.parse(window.localStorage.getItem(PROFILE_KEY) ?? 'null');
            return sub && saved?.sub === sub ? saved.profile : null;
        } catch {
            return null;
        }
    }

    /** Native only: a browser may be a shared computer. */
    private saveProfile(profile: UserProfile): void {
        const sub = this.userKey();
        if (!Capacitor.isNativePlatform() || !sub) {
            return;
        }
        try {
            window.localStorage.setItem(PROFILE_KEY, JSON.stringify({ sub, profile }));
        } catch {
            // Best-effort: the next launch just asks the server.
        }
    }

    private removeSavedProfile(): void {
        try {
            window.localStorage.removeItem(PROFILE_KEY);
        } catch {
            // Best-effort.
        }
    }

    /** Where a signed-in user lands: on native, the page they left (if recent), otherwise the default. */
    startUrl(): string {
        const last = Capacitor.isNativePlatform() ? this.lastRoute.read(this.userKey()) : null;
        return last ?? HAU_ROUTES.main.fullPath;
    }

    /**
     * Dev-only convenience for the `proxy` setup (localhost:4200 → dev backend).
     * Web login can't set a first-party cookie for localhost, so instead we feed
     * a JWT copied from a real dev session and send it as a Bearer token.
     * Source order: `?devToken=<jwt>` in the URL (copied into localStorage, then
     * stripped from the URL), else a previously-stored `localStorage.dev_jwt`.
     * No-op in production builds.
     */
    private async seedDevTokenIfPresent(): Promise<void> {
        if (environment.production || typeof window === 'undefined') {
            return;
        }

        try {
            const url = new URL(window.location.href);
            const urlToken = url.searchParams.get('devToken');
            if (urlToken) {
                window.localStorage.setItem('dev_jwt', urlToken);
                url.searchParams.delete('devToken');
                window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
            }

            const devToken = window.localStorage.getItem('dev_jwt');
            if (devToken) {
                await this.saveToken(devToken);
            }
        } catch {
            // Best-effort dev helper — never block bootstrap on it.
        }
    }

    /** Asks `/auth/me` who is signed in, giving up after SESSION_CHECK_TIMEOUT_MS. Never errors. */
    checkSessionStatus(): Observable<SessionStatus> {
        return defer(() => {
            this.lastSessionCheckAt = Date.now();
            return this.http.get<UserProfile>(`${this.API_URL}/auth/me`);
        }).pipe(
            timeout(SESSION_CHECK_TIMEOUT_MS),
            tap((profile) => this.applyProfile(profile)),
            map((): SessionStatus => 'authenticated'),
            catchError((error) => {
                console.error("Session check failed:", error);
                const rejected = error?.status === 401 || error?.error?.code === 'MEMBERSHIP_REVOKED';
                if (!rejected && Capacitor.isNativePlatform() && this.sessionContext.context() === null) {
                    this.sessionContext.set(this.tokenClaims()?.ctx);
                }
                return of<SessionStatus>(rejected ? 'unauthenticated' : 'unknown');
            })
        );
    }

    checkSession(): Observable<boolean> {
        return this.checkSessionStatus().pipe(map((status) => status === 'authenticated'));
    }

    /** True when the last `/auth/me` is old enough to ask again in the background. */
    isRevalidationDue(): boolean {
        return Date.now() - this.lastSessionCheckAt >= REVALIDATE_EVERY_MS;
    }

    /**
     * Returns the cached profile if one is already known (populated by a
     * prior checkSession() call), otherwise fetches it from /auth/me. Used by
     * authGuard (to read must_change_password without re-fetching on every
     * navigation) and by the Settings screen (is_company_managed, to decide
     * whether to show the self-service "change password" entry).
     */
    getProfile(): Observable<UserProfile | null> {
        const cached = this.profile$.value;
        if (cached) {
            return of(cached);
        }

        return this.http.get<UserProfile>(`${this.API_URL}/auth/me`).pipe(
            tap((profile) => this.applyProfile(profile)),
            catchError((error) => {
                console.error("Profile fetch failed:", error);
                return of(null);
            })
        );
    }

    /**
     * Drops every user-scoped client cache (bootstrap data + its 5-minute TTL, car list,
     * open car, ...). Called whenever a session starts or changes, so a new user/context
     * never inherits the previous one's data. Not called on token refresh or normal
     * navigation. SessionReset is handled by each feature state that needs to clear
     * itself (car list, car details, ...) — auth doesn't need to know which those are.
     */
    private resetUserState(): void {
        // Earlier pages may belong to another user/context and no longer be reachable.
        this.navHistory.clear();
        this.lastRoute.clear();
        this.removeSavedProfile();
        this.lastSessionCheckAt = 0;
        this.store.dispatch([
            new BootstrapActions.Reset(),
            new SessionReset(),
        ]);
    }

    private applyProfile(profile: UserProfile): void {
        const previous = this.profile$.value;
        if (previous && previous.id !== profile.id) {
            this.resetUserState();
            void this.offlineStore.clear();
        }
        this.profile$.next(profile);
        this.sessionContext.set(profile.ctx);
        this.saveProfile(profile);
    }

    /** Last used login tab (Personal/Business); defaults to personal. Never throws. */
    getLoginTab(): LoginTab {
        // Business UI hidden: see environment.showBusiness. The stored value is kept.
        if (!environment.showBusiness) {
            return 'personal';
        }
        try {
            return window.localStorage.getItem(this.loginTabKey) === 'business' ? 'business' : 'personal';
        } catch {
            return 'personal';
        }
    }

    setLoginTab(tab: LoginTab): void {
        try {
            window.localStorage.setItem(this.loginTabKey, tab);
        } catch {
            // Best-effort convenience only.
        }
    }

    redirectToMainIfAuthenticated(router: Router): void {
        this.checkSession().subscribe((isAuthenticated) => {
            if (isAuthenticated) {
                void router.navigateByUrl(this.startUrl(), { replaceUrl: true });
            }
        });
    }

    refreshSession(): Observable<boolean> {
        const result$ = this.refreshResult$.pipe(
            filter(result => result !== null),
            take(1),
            switchMap(result => result ? of(true) : throwError(() => this.refreshError ?? new Error('Refresh failed')))
        );
        if (this.isRefreshing) return result$;

        this.isRefreshing = true;
        this.refreshError = null;
        this.refreshResult$.next(null);

        // The refresh runs on its own subscription, never the caller's: callers
        // (autocomplete/map lookups behind switchMap) get cancelled all the time,
        // and cancelling the refresh with them left isRefreshing stuck at true,
        // so every later request waited forever on a refresh that never ran.
        this.http.post<{ accessToken?: string }>(`${this.API_URL}/auth/refresh`, {}).pipe(
            // Web relies on the httpOnly cookie set by this call; native has no
            // cookie jar, so it must persist the returned access token itself.
            // The write must complete (await it) before this resolves — if the app
            // gets backgrounded/killed right after, an un-awaited write can be lost,
            // leaving the next launch with a stale token.
            // Without a limit a hanging request would leave every later caller waiting.
            timeout(REFRESH_TIMEOUT_MS),
            switchMap((response) => response?.accessToken
                ? from(this.saveToken(response.accessToken))
                : of(undefined)),
            map(() => {
                this.isRefreshing = false;
                this.refreshResult$.next(true);
                return true;
            }),
            catchError((error) => {
                this.isRefreshing = false;
                this.refreshError = error;
                this.refreshResult$.next(false);
                console.error("Refresh token failed:", error);
                return of(false);
            })
        ).subscribe();
        return result$;
    }


    loginWithGoogle(context: LoginContext = 'personal') {
        const origin = encodeURIComponent(window.location.origin);
        const loginUrl = `${this.API_URL}/auth/google?context=${context}&origin=${origin}`;

        if (Capacitor.isNativePlatform()) {
            void Browser.open({ url: loginUrl });
            return;
        }

        window.location.href = loginUrl;
    }

    /**
     * Null hides the button: the server is not set up for this platform, is unreachable or too old,
     * or this iOS build has no native plugin. iOS never falls back to the browser flow.
     */
    appleSignInMode(): Observable<AppleSignInMode | null> {
        const ios = Capacitor.getPlatform() === 'ios';
        if (ios && !Capacitor.isPluginAvailable('AppleSignIn')) {
            return of(null);
        }
        return this.http.get<{ native: boolean; web: boolean }>(`${this.API_URL}/auth/apple/status`).pipe(
            map((status): AppleSignInMode | null => {
                if (ios) {
                    return status?.native ? 'native' : null;
                }
                return status?.web ? 'web' : null;
            }),
            catchError(() => of(null)),
        );
    }

    /** Browser redirect flow; comes back exactly like the Google one. */
    loginWithAppleRedirect(context: LoginContext = 'personal'): void {
        const origin = encodeURIComponent(window.location.origin);
        const loginUrl = `${this.API_URL}/auth/apple?context=${context}&origin=${origin}`;

        if (Capacitor.isNativePlatform()) {
            void Browser.open({ url: loginUrl });
            return;
        }

        window.location.href = loginUrl;
    }

    /**
     * iOS: server nonce -> system sheet -> server verifies the identity token. The session token comes
     * back in the response body, never through a URL. Resolves 'cancelled' when the sheet is dismissed.
     */
    async loginWithAppleNative(context: LoginContext = 'personal'): Promise<'signed-in' | 'cancelled'> {
        const { nonce, challenge } = await firstValueFrom(
            this.http.get<{ nonce: string; challenge: string }>(`${this.API_URL}/auth/apple/challenge`));

        let credential: AppleAuthorization;
        try {
            credential = await this.appleSignIn.authorize({ nonce });
        } catch (error) {
            if ((error as { code?: string })?.code === 'CANCELED') {
                return 'cancelled';
            }
            throw error;
        }

        const name = this.rememberAppleName(credential);
        const response = await firstValueFrom(
            this.http.post<{ accessToken: string; ctx?: SessionContext }>(`${this.API_URL}/auth/apple/native`, {
                identityToken: credential.identityToken,
                authorizationCode: credential.authorizationCode,
                challenge,
                context,
                ...name,
            }));
        this.forgetAppleName();

        // Same order as the local login: context before the token flips isLoggedIn$.
        this.resetUserState();
        void this.offlineStore.clear();
        this.sessionContext.set(response.ctx);
        await this.saveToken(response.accessToken);
        return 'signed-in';
    }

    private rememberAppleName({ givenName, familyName }: AppleAuthorization): { givenName?: string; familyName?: string } {
        try {
            if (givenName || familyName) {
                window.localStorage.setItem(this.appleNameKey, JSON.stringify({ givenName, familyName }));
                return { givenName, familyName };
            }
            return JSON.parse(window.localStorage.getItem(this.appleNameKey) ?? '{}');
        } catch {
            return { givenName, familyName };
        }
    }

    private forgetAppleName(): void {
        try {
            window.localStorage.removeItem(this.appleNameKey);
        } catch {
            // Best-effort cleanup only.
        }
    }

    /**
     * Company-issued username+password login (no Google identity) — e.g.
     * the short, globally-unique username plus a company-set password.
     * Mirrors the OAuth flows' token-persistence convention: always call
     * saveToken with the returned accessToken, regardless of platform — web
     * also gets the access_token httpOnly cookie set server-side, but we still
     * persist the token client-side the same way everywhere else does.
     */
    loginLocal(
        identity: { username: string },
        password: string,
    ): Observable<{ mustChangePassword: boolean }> {
        return this.http.post<{ accessToken: string; mustChangePassword: boolean; ctx?: SessionContext }>(`${this.API_URL}/auth/local-login`, { ...identity, password, context: 'business' }).pipe(
            // Set ctx before saveToken: saveToken flips isLoggedIn$, which makes the
            // login screen navigate into /main right away.
            tap((response) => {
                this.resetUserState();
                void this.offlineStore.clear();
                this.sessionContext.set(response.ctx);
            }),
            switchMap((response) => from(this.saveToken(response.accessToken)).pipe(map(() => ({ mustChangePassword: response.mustChangePassword })))),
        );
    }

    /**
     * Picks the active organization for a business session (`POST /auth/context`),
     * stores the new token exactly like login does, then re-reads /auth/me so the
     * profile and SessionContextService carry the organization name too.
     * Errors carry `error.error.code` = PERSONAL_SESSION | NOT_ORG_MEMBER.
     */
    selectOrganization(organizationId: number): Observable<void> {
        return this.http.post<{ accessToken: string; ctx: SessionContext }>(`${this.API_URL}/auth/context`, { organizationId }).pipe(
            tap((response) => {
                this.resetUserState();
                this.sessionContext.set(response.ctx);
            }),
            switchMap((response) => from(this.saveToken(response.accessToken))),
            switchMap(() => this.http.get<UserProfile>(`${this.API_URL}/auth/me`)),
            tap((profile) => this.applyProfile(profile)),
            map(() => undefined as void),
        );
    }

    /**
     * Changes the password for a company-managed (local-login) account.
     * Covers both the forced first-change flow (currentPassword is whatever
     * the user just logged in with — the shared default) and a later
     * voluntary change — same endpoint, same body shape either way.
     */
    changePassword(currentPassword: string, newPassword: string): Observable<void> {
        return this.http.post<void>(`${this.API_URL}/auth/change-password`, { currentPassword, newPassword }).pipe(
            // Clear the forced flag on the cached profile immediately so the
            // guard stops redirecting to /auth/change-password without
            // waiting for the next /auth/me round trip.
            tap(() => {
                const current = this.profile$.value;
                if (current) {
                    const updated = { ...current, must_change_password: false };
                    this.profile$.next(updated);
                    this.saveProfile(updated);
                }
            }),
        );
    }

    async handleOAuthCallback(url: string): Promise<boolean> {
        try {
            const parsed = new URL(url);
            const isTokenPath =
                parsed.pathname === '/auth/token' ||
                parsed.pathname.endsWith('/auth/token');

            if (!isTokenPath) {
                return false;
            }

            const token = parsed.searchParams.get('token');
            if (token) {
                await this.startSession(token);
                return true;
            }
        } catch {
            return false;
        }

        return false;
    }

    /** Google login landing: a brand-new session, so user-scoped client state is dropped before the token is stored. */
    async startSession(token: string): Promise<void> {
        this.resetUserState();
        void this.offlineStore.clear();
        await this.saveToken(token);
    }

    // Awaited on purpose: the app can be backgrounded/killed a moment after
    // login or refresh, and an un-awaited secure-storage write can be lost,
    // leaving the next launch with a stale or missing token.
    async saveToken(token: string): Promise<void> {
        this.cachedToken = token;
        this.isLoggedIn$.next(true);
        try {
            await SecureStoragePlugin.set({ key: this.tokenKey, value: token });
        } catch {
            // Best-effort persistence — in-memory cache still reflects the new token.
        }
    }

    getToken(): string | null {
        return this.cachedToken;
    }

    hasToken(): boolean {
        return !!this.cachedToken;
    }

    async clearLocalAuth(): Promise<void> {
        this.cachedToken = null;
        this.isLoggedIn$.next(false);
        this.profile$.next(null);
        this.sessionContext.clear();
        this.resetUserState();
        void this.offlineStore.clear();
        try {
            await SecureStoragePlugin.remove({ key: this.tokenKey });
        } catch {
            // Already absent — nothing to clean up.
        }
    }

    /**
     * The server rejected the session. Local state is cleared right away (the
     * logout request is stamped with the token before that), so nothing that
     * runs next still sees a signed-in user while the request is in flight.
     */
    endSession(): void {
        this.http.post<void>(`${this.API_URL}/auth/logout`, {}).pipe(catchError(() => of(undefined))).subscribe();
        void this.clearLocalAuth();
    }

    logout(): Observable<void> {
        return this.http.post<void>(`${this.API_URL}/auth/logout`, {}).pipe(
            catchError(() => of(undefined as void)),
            switchMap(() => from(this.clearLocalAuth())),
        );
    }
}