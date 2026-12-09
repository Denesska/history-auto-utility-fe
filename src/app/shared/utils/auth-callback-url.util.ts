/**
 * True when `url` is the native OAuth return link carrying the session token:
 * - Android: `https://localhost/auth/token?token=...`
 * - iOS: `ro.denhau.hau:///auth/token?token=...` (custom scheme, see Info.plist)
 *
 * Parsed by hand because `new URL()` treats non-special schemes differently
 * (`ro.denhau.hau://auth/token` yields host `auth` and path `/token`, while the
 * triple-slash form yields an empty host and path `/auth/token`).
 */
export function isAuthTokenCallbackUrl(url: string): boolean {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)(\/[^?#]*)?/i.exec(url);
  if (!match) {
    return false;
  }

  const host = match[1].toLowerCase();
  const path = match[2] ?? '';
  const hostAndPath = host === 'auth' ? `/auth${path}` : path;

  return hostAndPath === '/auth/token' || hostAndPath.endsWith('/auth/token');
}
