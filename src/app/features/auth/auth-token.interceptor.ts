import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { AuthService } from '@hau/features/auth/auth.service';
import { currentClientInfo } from '@hau/core/app-update/client-info';

// Identifies the client to the backend's activity tracking (admin page:
// platform split, app-version adoption, who still has to update).
function clientHeaders(): Record<string, string> {
  const { version, build } = currentClientInfo();
  return {
    'X-Client-Platform': Capacitor.getPlatform(),
    'X-Client-Version': version,
    ...(build ? { 'X-Client-Build': String(build) } : {}),
  };
}

export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.getToken();
  // Temporary diagnostic: lets us tell on the server whether two requests
  // came from the same running app instance or from a fresh app restart.
  const headers: Record<string, string> = { ...clientHeaders(), 'X-Client-Instance': authService.instanceId };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return next(req.clone({ setHeaders: headers }));
};
