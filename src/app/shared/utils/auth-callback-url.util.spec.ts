import { isAuthTokenCallbackUrl } from './auth-callback-url.util';

describe('isAuthTokenCallbackUrl', () => {
  it('matches the iOS custom scheme with an empty host', () => {
    expect(isAuthTokenCallbackUrl('ro.denhau.hau:///auth/token?token=abc')).toBeTrue();
  });

  it('matches the iOS custom scheme with host "auth"', () => {
    expect(isAuthTokenCallbackUrl('ro.denhau.hau://auth/token?token=abc')).toBeTrue();
  });

  it('matches the Android https callback', () => {
    expect(isAuthTokenCallbackUrl('https://localhost/auth/token?token=abc')).toBeTrue();
  });

  it('rejects other paths and non-URLs', () => {
    expect(isAuthTokenCallbackUrl('ro.denhau.hau:///main/cars')).toBeFalse();
    expect(isAuthTokenCallbackUrl('ro.denhau.hau://token?token=abc')).toBeFalse();
    expect(isAuthTokenCallbackUrl('https://localhost/auth/login')).toBeFalse();
    expect(isAuthTokenCallbackUrl('not a url')).toBeFalse();
  });
});
