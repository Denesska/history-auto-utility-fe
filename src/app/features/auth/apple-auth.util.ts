/** `?error=` values the sign-in flows come back with -> text shown on the login screen. */
const APPLE_ERROR_KEYS: Record<string, string> = {
    apple_failed: 'auth.apple.errors.failed',
    apple_email_required: 'auth.apple.errors.emailRequired',
    apple_email_unverified: 'auth.apple.errors.emailUnverified',
    apple_account_conflict: 'auth.apple.errors.accountConflict',
    account_disabled: 'auth.apple.errors.accountDisabled',
};

export function appleErrorKey(error: string | null | undefined): string | null {
    return (error && APPLE_ERROR_KEYS[error]) || null;
}
