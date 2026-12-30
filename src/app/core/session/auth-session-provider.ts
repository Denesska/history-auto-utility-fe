import { InjectionToken } from '@angular/core';
import type { Observable } from 'rxjs';

/** Read-only view of authentication state consumed by core services. */
export interface AuthSessionProvider {
  readonly isLoggedIn$: Observable<boolean>;
}

// AuthService implements this contract. The app composition root binds its
// existing singleton so core does not depend on the auth feature.
export const AUTH_SESSION_PROVIDER = new InjectionToken<AuthSessionProvider>('AUTH_SESSION_PROVIDER');
