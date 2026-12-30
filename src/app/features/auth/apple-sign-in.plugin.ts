import { InjectionToken } from '@angular/core';
import { registerPlugin } from '@capacitor/core';

export interface AppleAuthorization {
    identityToken: string;
    authorizationCode?: string;
    /** Apple sends the name on the first authorization only. */
    givenName?: string;
    familyName?: string;
}

/**
 * The app's own iOS plugin (`ios/App/App/AppleSignInPlugin.swift`): the system Sign in with Apple sheet.
 * A dismissed sheet rejects with code `CANCELED`.
 */
export interface AppleSignInPlugin {
    authorize(options: { nonce: string }): Promise<AppleAuthorization>;
}

/** A token so tests can replace the native plugin (Capacitor's proxy cannot be spied on). */
export const APPLE_SIGN_IN = new InjectionToken<AppleSignInPlugin>('AppleSignIn', {
    providedIn: 'root',
    factory: () => registerPlugin<AppleSignInPlugin>('AppleSignIn'),
});
