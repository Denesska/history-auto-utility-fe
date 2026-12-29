import {inject} from '@angular/core';
import {CanActivateFn, Router, UrlTree} from '@angular/router';
import {Capacitor} from '@capacitor/core';
import {AuthService, UserProfile} from './auth.service';
import {SessionContextService} from '@hau/core/session/session-context.service';
import {AUTH_ROUTES} from '@hau/features/auth/auth.routes.const';
import {map} from 'rxjs/operators';
import {catchError, of} from 'rxjs';

/** Where the account's pending obligations send it instead of `url`, or null. */
function gateRedirect(router: Router, profile: UserProfile | null, url: string): UrlTree | null {
    const targetPath = url.split('?')[0];
    const isChangePasswordRoute = url === AUTH_ROUTES.changePassword.fullPath;
    const isLegalConsentRoute = targetPath === AUTH_ROUTES.legalConsent.fullPath;
    // must_change_password is false for every normal Google account.
    if (profile?.must_change_password && !isChangePasswordRoute) {
        return router.createUrlTree([AUTH_ROUTES.changePassword.fullPath], { queryParams: { forced: true } });
    }

    // GDPR gate (see features/legal/FEATURE.md): a pending Terms/Privacy
    // acceptance blocks every other authenticated route, including the
    // org picker — the consent screen itself and the forced password
    // change are the only two exits, so neither one redirects here.
    if (profile?.legal?.needsAcceptance && !isLegalConsentRoute && !isChangePasswordRoute) {
        return router.createUrlTree([AUTH_ROUTES.legalConsent.fullPath], { queryParams: { returnUrl: url } });
    }
    return null;
}

/** Native: the page is already shown from saved data; act on what the server says once it answers. */
function revalidateInBackground(authService: AuthService, router: Router, url: string): void {
    if (!authService.isRevalidationDue()) {
        return;
    }
    authService.checkSessionStatus().subscribe((status) => {
        const current = router.getCurrentNavigation() ? url : router.url;
        if (status === 'unauthenticated') {
            // The login page sends a user who still has a token back into the app.
            if (authService.hasToken()) authService.endSession();
            void router.navigate([AUTH_ROUTES.login.fullPath], { queryParams: { returnUrl: current } });
            return;
        }
        if (status === 'authenticated') {
            const redirect = gateRedirect(router, authService.profile$.value, current);
            if (redirect) void router.navigateByUrl(redirect);
        }
    });
}

export const authGuard: CanActivateFn = (route, state) => {
    const authService = inject(AuthService);
    const router = inject(Router);
    const returnUrl = state.url;
    const native = Capacitor.isNativePlatform();
    const toLogin = (extra: Record<string, unknown> = {}) =>
        router.createUrlTree([AUTH_ROUTES.login.fullPath], { queryParams: { returnUrl, ...extra } });
    const pass = () => gateRedirect(router, authService.profile$.value, returnUrl) ?? true;

    // Native never waits for the network when it can decide from the device.
    if (native) {
        if (!authService.hasToken()) {
            return toLogin();
        }
        if (authService.profile$.value) {
            revalidateInBackground(authService, router, returnUrl);
            return pass();
        }
    }

    return authService.checkSessionStatus().pipe(
        map((status) => {
            if (status === 'unauthenticated') {
                return toLogin();
            }
            // Unreachable server: native trusts the stored token, web needs a profile already in memory.
            if (status === 'unknown' && !native && !authService.profile$.value) {
                return toLogin({ offline: 1 });
            }
            return pass();
        }),
    );
};

/** Native with a stored session never shows the login screen. */
export const loginRedirectGuard: CanActivateFn = () => {
    const authService = inject(AuthService);
    const router = inject(Router);
    return Capacitor.isNativePlatform() && authService.hasToken()
        ? router.parseUrl(authService.startUrl())
        : true;
};


/**
 * Runs after authGuard on /main (which just refreshed the session context from
 * /auth/me): a business session with no organization picked yet can't use any
 * business route, so send it to the organization picker. UX only — the backend
 * answers 403 NO_ORGANIZATION_SELECTED otherwise (handled in authErrorInterceptor).
 */
export const organizationSelectedGuard: CanActivateFn = () => {
    const sessionContext = inject(SessionContextService);
    const authService = inject(AuthService);
    const router = inject(Router);
    const decide = () => sessionContext.needsOrgSelection()
        ? router.createUrlTree([AUTH_ROUTES.selectOrganization.fullPath])
        : true;

    // Normally authGuard already filled the context. If it's still unknown, load
    // /auth/me once instead of deciding blind; never wait forever (errors -> let through,
    // the backend's 403 NO_ORGANIZATION_SELECTED handling in authErrorInterceptor takes over).
    if (sessionContext.context() !== null) {
        return decide();
    }
    return authService.checkSession().pipe(
        map(() => decide()),
        catchError(() => of(true)),
    );
};
