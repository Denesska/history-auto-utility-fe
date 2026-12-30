# Authentication

## Functionality

**Business is temporarily hidden** in test and production while it is being reworked (it
stays visible in development). There the login screen has no tabs, only the personal
"Continue with Google" (and "Continue with Apple") sign-in, so company accounts (username
and password) cannot sign in; if one tries Google or Apple, a message says the account cannot be used right now. Everything
about tabs, company accounts and companies below applies when business is shown.

**Staying signed in.** You stay signed in as long as you use the app at least once
every 30 days. You are sent back to the login screen only when you log out or the server
says the session is no longer valid, never just because the connection is weak or missing.

**Logging out with unsent entries (phone app).** If something added without signal has not been
sent yet, logging out (also switching to the business account) asks for confirmation, says how
many entries will be lost and deletes them if you confirm. Deleting the account deletes them too.
If the session ends by itself they are kept and sent after you sign in again; another user never
sees them.

**Opening the app on a phone.** If you are signed in, the app opens straight away, without
showing the login screen and without waiting for the network; the session is checked
quietly in the background. If you left it less than a day ago, it reopens on the same page
(otherwise on the usual start page). Opening it from a notification, a link or a shared
file takes you where that points.

**Without a connection.** In a browser, if the server cannot be reached and the app has
nothing to go on, the login screen says so and offers "Try again", which returns you to the
page you wanted. Pressing "Continue with Google" or "Continue with Apple" while offline only
shows a message; while a sign-in page is opening, it cannot be started a second time.

The login screen has two tabs, **Personal** and **Business**. The last tab used is
remembered for next time.

- **Personal tab** — "Continue with Google" and, when the server is set up for it,
  "Continue with Apple". A company-created account cannot
  sign in here: if it tries, the user is sent back to the login screen on the Business
  tab with a message explaining that this is a business account.
- **Business tab** — the company form (one short username such as `gandzde`, and the
  password), plus "Continue with Google" (and "Continue with Apple"). A "Remember username" checkbox saves just the
  username and prefills it next time (the password is never saved; unchecking removes it).
- **On phones** the login card sits right under a compact brand row so the whole form
  (tabs, fields, buttons) is visible without scrolling; the marketing text (trust
  badge, headline, description, feature highlights) follows below the card. The card
  subtitle differs per tab (Google wording on Personal, company-account wording on
  Business).
- **Choosing a company.** After a business sign-in the user works inside one company.
  If they belong to exactly one it is opened automatically; otherwise a "Choose a
  company" screen lists their companies (tap one to open it), pending invitations
  (with an Accept button, after which the company becomes selectable), any pending
  or rejected business account requests (see `features/organization/FEATURE.md` for
  the full approval flow), and a "Create company" or "Request business account"
  action (when the user has no company at all, the name field is shown right away
  for creation, or a request form is shown if approval is required). With nothing yet,
  the screen explains how to get started. A log out link is always available.
  Business pages can't be opened until a company is chosen, and if the user's
  membership is removed while signed in they are signed out to the Business tab.

There are three ways to sign in to the app:

- **Sign in with Google** — the primary, default path for regular users. One tap on
  "Continue with Google" on the login screen starts the standard Google OAuth flow;
  on success the user lands in the app. This works in the web app and in the Android and
  iOS apps: after Google sign-in the in-app browser closes and the user returns into the app, signed in.
- **Sign in with Apple** — an equal alternative next to Google (black button on the light
  theme, white on the dark one). On iPhone and iPad it opens Apple's own sheet; on the web
  and Android it opens Apple's sign-in page. Closing either without signing in shows no error.
  - Signing in again always reaches the same HAU account, whatever email or name Apple shows later.
  - The first time, if the person shares an email that already has a personal HAU account
    (for example one made with Google), that account is used and both buttons then work.
  - With **Hide My Email**, Apple gives a private relay address: it matches no existing
    account, so a new, separate account is created.
  - An account first made with Apple can also be opened with Google if the email is the same.
  - Deleting the account also withdraws HAU's access in the person's Apple Account.
  - Company accounts keep using their username and password.
- **Company account (username + password)** — for employees/drivers who don't have
  their own Google account, a company can create a username+password login for them
  directly (a short, globally-unique username such as `gandzde` that is suggested from
  the person's name, and a password the company gives out). On the Business tab of the login screen, the username and password fields and
  a sign-in button sit above the Google button. A wrong username or password shows a generic "incorrect
  username or password" message, without saying which one was wrong or whether the
  account is disabled.

**Forced password change.** Company-created accounts start out with (or can be reset
to) a shared, temporary password. The first time such an account signs in — or any
time after the company resets its password — the user is required to choose their
own password before they can do anything else in the app. They're shown a screen
explaining that their company set a temporary password and asking them to choose
their own, with three fields: current password, new password, and confirm new
password. The new password must be at least 8 characters long and contain at least
one letter and one digit; the screen won't let them submit until that's satisfied
and the two new-password fields match. Getting the current password wrong shows an
inline error. Once changed, they continue straight into the app. This forced screen
reappears on every subsequent login/navigation attempt until the password is
actually changed — there's no way to dismiss or skip it.

**Voluntary password change.** A company-account user who isn't forced to change
anything can still do so whenever they like, from the Settings screen ("Account"
section) — a "Change password" entry opens the same change-password screen, just
with plain "change your password" wording instead of the "your company set a
temporary password" explanation, and a "Cancel" option. On success, a brief
confirmation message appears and they're taken back to Settings. This entry only
appears for company-managed accounts — a Google-identity account manages its
password through Google itself, so it never sees this option.

## Implementation

**Business UI flag:** `showBusiness` in `src/environments/environment*.ts` (`true` for dev,
local and proxy; `false` for test, prod and the base `environment.ts`). Set it to `true` and
rebuild to bring business back; the backend is unchanged. It hides the login tabs,
`AuthService.getLoginTab()` always answers `personal` (the stored `hau_login_tab` is kept),
and the company-account error shows `auth.login.companyAccountUnavailable`. It also gates the
"switch to business" entries (main sidebar, settings), the business sections in Admin, the
company lines on the public account-deletion page and, in non-business sessions, the
organization/business notifications. Already active business sessions, routes and guards are
not affected. Every gated place is marked `Business UI hidden: see environment.showBusiness`.

- `select-organization/`: company name (create or business-access request) and note use `<app-form-field>` projection with manual state (`[required]`, `[error]` driven by `createAttempted`/`requestAttempted` signals); submit goes through `revealInvalidFields(new FormGroup({}), host, { extraInvalid })` to scroll/focus the first red field. Submit buttons are no longer disabled for empty input — pressing them reveals the errors. No local field CSS.

**Public API: `index.ts`** exports `AuthService`, `AUTH_ROUTES`, `authGuard` and `organizationSelectedGuard` — what the shell/composition root and other features import from `auth/`.

### Sign in with Apple

Frontend: `apple-sign-in.plugin.ts` (the local iOS plugin, behind the `APPLE_SIGN_IN` token),
`apple-auth.util.ts` (`?error=` codes -> text), `AuthService.appleSignInMode()` /
`loginWithAppleNative()` / `loginWithAppleRedirect()`, the button in `login/`. iOS:
`ios/App/App/AppleSignInPlugin.swift` (registered in `MainViewController`) and the
`com.apple.developer.applesignin` entitlement. No npm package: the community plugin (7.1.0)
pins `capacitor-swift-pm` 7.x and cannot resolve against Capacitor 8.

Backend: `history-auto-utility-be/src/modules/auth/apple/` (+ `auth-session.service.ts`, shared
with Google).

| Endpoint | Used by |
|---|---|
| `GET /auth/apple/status` -> `{ native, web }` | decides whether the button shows |
| `GET /auth/apple/challenge`, `POST /auth/apple/native` | iOS: server nonce, then identity token -> `{ accessToken, ctx }` in the body (no URL handover) |
| `GET /auth/apple?context&origin`, `POST /auth/apple/callback` | web and Android: `form_post` redirect, ends like Google (`/main/cars` with the cookie, or `…/auth/token?token=`); errors come back as `?error=`, on mobile through `/auth/token` because Android only intercepts that path |

- Identity token: RS256 signature against Apple's JWKS, issuer, audience (bundle id for
  native, Services ID for web), expiry, single-use nonce. The redirect flow also checks
  `state`; both are kept in a signed `SameSite=None` cookie (the callback is a cross-site POST).
- Account: `User.apple_sub`. A new Apple-only account has `google_id = apple:<uuid>` (that
  column is the session subject of every account). Linking by email only when Apple says the
  email is verified, never to company-managed, disabled or already-linked accounts. In the
  other direction `GoogleStrategy` takes over an `apple:` account with the same Google-verified
  email (its `google_id` changes, so its older sessions end).
- Revocation: the authorization code is exchanged at login and the refresh token stored in
  `User.apple_tokens`, encrypted with `FieldEncryptionService` (`CONTRACT_ENCRYPTION_KEY`).
  Account deletion revokes it; a failure is logged and never blocks the deletion.
- Configuration: `APPLE_*` in the backend `.env.example`. Unset = button hidden, endpoints 404.
  SQL: `prisma/sql/2026-12-29-apple-login.sql`.
- Not done: Apple's server-to-server notifications (revoking access in iOS Settings does not end
  a running HAU session), linking an Apple ID to an existing account from Settings (needed for
  Hide My Email users), and the privacy policy still names only Google.

### Frontend
- **`AuthService`** (`auth.service.ts`) — all auth state and calls:
  - `loginWithGoogle()` / `handleOAuthCallback()` / `TokenComponent` (`token/`) — existing
    Google OAuth flow, unchanged.
  - `loginLocal({ username }, password)` — `POST /auth/local-login`, body
    `{ username, password }` (a value with `@` is treated by the backend as the legacy
    email-form identifier). Response `{ accessToken, mustChangePassword }`. Always calls
    `saveToken()` with the returned token, same convention as every other login path
    (`handleOAuthCallback`, `refreshSession`) — web also gets an `access_token` httpOnly
    cookie set server-side, but the client-side persistence path is identical everywhere.
  - `changePassword(currentPassword, newPassword)` — `POST /auth/change-password`
    (requires the caller to already be authenticated — same `JwtAuthGuard`-protected
    endpoint backs both the forced first-change flow and the voluntary one, same body
    shape). On success, optimistically clears `must_change_password` on the cached
    profile so the guard (below) stops redirecting immediately, without waiting for
    the next `/auth/me` round trip.
  - `checkSessionStatus()` — calls `GET /auth/me` (8 s timeout), stores the response in
    `profile$` and returns `'authenticated' | 'unauthenticated' | 'unknown'`.
    `'unauthenticated'` only for a 401 (after a refresh the server rejected too) or
    `MEMBERSHIP_REVOKED`; offline, timeouts and 5xx are `'unknown'`. `checkSession()` is the
    boolean form (`true` only when authenticated). `UserProfile` is
    `{ id, email, google_id?, must_change_password, is_company_managed, ctx?, legal? }`
    — `must_change_password`/`is_company_managed` are always present and `false` for
    a normal Google account; `ctx` is the session context (see "Session context +
    business login" below); `legal` is the GDPR acceptance status (`LegalStatus` —
    see the "GDPR legal consent gate" section below).
  - `getProfile()` — returns the cached `profile$` value if one exists, otherwise
    fetches `/auth/me` itself. Used anywhere that just needs the profile without
    caring about re-validating the session on every call (the Settings screen, to
    decide whether to show "Change password").
  - `profile$` is cleared (`next(null)`) in `clearLocalAuth()` so a different account
    logging in after a logout never inherits a stale cached profile.
  - **Saved session (native only).** The last profile is kept in `localStorage`
    (`hau.profile`, tied to the token's `sub`) and restored by `init()`, with the session
    context (from the profile, else the token's `ctx` claim). Removed whenever user state is
    reset (logout, new session, context switch). Never written on web (shared computers).
    `startUrl()` is where a signed-in user lands (last route, else `/main`).
  - **Saved data copies** (`core/offline/`) are wiped on logout, session end, a new session and
    an account change, not on a context switch (copies are kept per context).
  - **Unsent entries** (outbox, `core/offline/`) survive all of the above. Explicit logout buttons
    (main menu logout and switch to business, settings logout, switch and account deletion, choose
    company, legal consent decline) call `UnsentLogoutService` first; a new one must do the same.
  - `refreshSession()` has a 15 s timeout; `endSession()` calls logout and clears local
    state without waiting for the answer (no redirect loop through the login guard).
  - **`authErrorInterceptor`** ends the session only when the refresh (or the retried
    request) answers 401. Any other refresh failure just fails that request.
  - **Cold start:** `'**'` and `/auth/login` (`loginRedirectGuard`) send a native user with a
    token to `startUrl()`; login is never rendered. Unknown-route restore rules:
    `core/navigation/FEATURE.md`.

- **`authGuard`** (`auth.guard.ts`) — `canActivate` on the `/main` route subtree,
  and (as of the GDPR consent feature) also on `/auth/select-organization` and
  `/auth/legal-consent` directly.
  - **Native:** no token -> login; a profile in memory (saved or fresh) -> decides at once
    and revalidates in the background at most once a minute (a changed gate navigates there,
    a confirmed 401 ends the session); no profile -> waits for `checkSessionStatus()`, and
    lets the user through if it is `'unknown'` (the backend still enforces the gates).
  - **Web:** waits for `checkSessionStatus()`; `'unknown'` passes only with a profile already
    in memory, otherwise login with `?returnUrl=&offline=1` (notice and retry button).

  It then reads `authService.profile$.value` and runs two checks in order:
  1. `must_change_password`. If it's `true` and the target `state.url` isn't
     already the change-password route itself, it redirects to
     `AUTH_ROUTES.changePassword.fullPath` with `?forced=true` and blocks the
     original navigation. `must_change_password` is `false` for every normal
     Google account, so this branch never fires for them.
  2. `profile.legal?.needsAcceptance` (GDPR gate — see
     `features/legal/FEATURE.md`). If `true`, and the target isn't already the
     legal-consent route or the change-password route, it redirects to
     `AUTH_ROUTES.legalConsent.fullPath` with `?returnUrl=<attempted url>` and
     blocks the navigation. This runs for every authenticated route, including
     `/auth/select-organization` — a pending acceptance blocks the org picker
     too, since `organizationSelectedGuard` only runs after `authGuard` in
     `/main`'s `canActivate` array.
  Both redirect checks compare against the route's own full path so neither
  guard loops back onto itself; for change-password this is currently a no-op
  protection in the `/main` subtree (since `authGuard` doesn't guard
  `/auth/change-password` itself), but it's a real, exercised check for
  `/auth/legal-consent`, which `authGuard` does guard directly.

- **`AUTH_ROUTES`** (`auth.routes.const.ts`) — added `changePassword: { path:
  'change-password', fullPath: '/auth/change-password' }`, alongside the existing
  `login` and `token` entries.

- **`ChangePasswordComponent`** (`change-password/`) — standalone, lazy-loaded route
  at `/auth/change-password` (`auth.routes.ts`), visually modeled on
  `login.component.html`'s `.login-card` (same card/shadow/spacing language, no
  two-column layout — this screen lives outside the authenticated shell, so it has no
  top bar / `HeaderActionsService` to hook into). Reads a `forced` query param
  (`route.snapshot.queryParamMap`) to decide its framing and post-success behavior:
  - `forced=true` (set by `authGuard`'s redirect, or by the login screen itself
    right after a local-login response with `mustChangePassword: true`) → shows the
    "your company set a temporary password" copy, no Cancel button, and on success
    navigates to `HAU_ROUTES.main.fullPath` (`replaceUrl: true`).
  - no `forced` param (reached via the Settings screen's "Change password" entry) →
    shows plain "change your password" copy, a Cancel button (back to Settings), and
    on success shows a toast (`ToastController`, matching the pattern used elsewhere
    in the app, e.g. `documents-form.component.ts`) and navigates to
    `HAU_ROUTES.settings.fullPath`.
  Client-side validation (min 8 chars, at least one letter + one digit, new/confirm
  match) is computed reactively from signals and disables the submit button until
  satisfied; the backend is still authoritative — a `401` response maps to
  `auth.changePassword.wrongCurrentPassword`, anything else to
  `auth.changePassword.genericError`.

- **Login screen** (`login/login.component.ts`/`.html`/`.scss`) — the local-login
  form is shown on the Business tab (see "Session context + business login" below).
  Submitting calls `authService.loginLocal(...)`:
  - if `mustChangePassword` is `true`, it navigates explicitly to
    `AUTH_ROUTES.changePassword.fullPath` with `?forced=true`. This is necessary
    because the pre-existing `isLoggedIn$` subscription in `ngOnInit` (which reacts
    to `saveToken()` setting `isLoggedIn$` to `true` — already fired by this point,
    since `saveToken()` runs inside `loginLocal`'s pipe before this response arrives)
    calls `redirectToMainIfAuthenticated()`, which has no concept of a forced
    password change and would otherwise send the user straight into `/main` (from
    which `authGuard` would then bounce them back out anyway — functionally
    harmless, but this explicit navigation avoids that flash).
  - if `mustChangePassword` is `false`, the component does nothing extra — the
    existing `isLoggedIn$` subscription already redirects into the app once the
    token is saved, so a second navigation call here would just duplicate it.
  - A failed attempt sets `auth.localLogin.invalidCredentials` without
    distinguishing wrong-username vs. wrong-password vs. disabled-account (the
    backend doesn't distinguish these either).

- **Mobile "learn more" hint** — below 768px a muted line with a chevron under the login card (`.login-learn-more`, `login.learnMore`) smooth-scrolls to the marketing content; hidden on desktop.

- **Login layout / scrolling** — the login page is a plain `<div>` (no `<ion-content>`),
  and `<ion-router-outlet>` gives the routed host `.ion-page` (`position: absolute;
  overflow: hidden`), so the page was clipped and could not scroll on phones. Fix:
  `:host { overflow-y: auto }` in `login.component.scss` makes the host the scroll
  container (and `.login-page` has `flex: 0 0 auto` because `.ion-page` is a flex column).
  Below 768px a media block at the end of the SCSS reorders the left column with flex
  `order` (brand, card, trust badge, headline, description, features, footer) and
  tightens paddings; touch targets stay >= 44px. Desktop DOM order is unchanged.
  `change-password` and `select-organization` carry the same `:host` scroll rule (and `flex: 0 0 auto` on their page wrapper). Any new plain (non-`ion-content`) auth page needs it too.

- **Session context + business login (frontend)**
  - `SessionContextService` (`core/session/session-context.service.ts` — moved out of
    `features/auth/` in the feature-boundaries refactor, since cars/documents/maintenance/
    settings/main/organization/shared all need it and shouldn't have to import a feature
    to get it) is the single source for the
    session context: signals `context`, `isBusiness`, `isPersonal`, `activeOrgId`,
    `activeOrgName`, `activeOrgRole`, `needsOrgSelection`; `set()` / `clear()` are called
    by `AuthService` only (from `/auth/me`, login responses, `POST /auth/context`, and
    `clearLocalAuth()`). `UserProfile.ctx` carries the same shape.
  - `AuthService.resetUserState()` (called on login, context switch and logout) drops
    every user-scoped client cache: it clears `NavigationHistoryService`, then dispatches
    `BootstrapActions.Reset()` and `SessionReset` (`core/session/session.actions.ts`).
    `SessionReset` is a core action with no feature dependencies — `CarListState` and
    `CarDetailsState` each handle it (alongside their own `CarListActions.Reset`/
    `CarDetailsActions.ClearCurrentCar`) to clear the car list and the currently-open car.
    This replaced `AuthService` dispatching `CarListActions.Reset`/
    `CarDetailsActions.ClearCurrentCar` directly, which made auth depend on the cars feature.
  - `AuthService`: `loginWithGoogle(context)` adds `context=` to the URL; `loginLocal`
    sends `context: 'business'`; `selectOrganization(id)` -> `POST /auth/context`, stores
    the token like login, re-reads `/auth/me` (so `orgName` is populated);
    `getLoginTab()/setLoginTab()` wrap localStorage `hau_login_tab`.
  - Login screen: tabs (segmented control styled in `login.component.scss`), localStorage
    `hau_business_username` for the remember checkbox (all access in try/catch; the retired
    `hau_business_company_code` key is removed on load), handles
    `?error=company_account_personal_login` by switching to Business + notice.
  - `SelectOrganizationComponent` (`select-organization/`) at `/auth/select-organization`
    (guarded by `authGuard`); uses `OrganizationApiService` (`myOrganizations`,
    `acceptInvitation`, `createOrganization`). Personal sessions are bounced to `/main`.
  - `organizationSelectedGuard` (in `auth.guard.ts`) runs after `authGuard` on `/main`
    (see `app.routes.ts`): business with `orgId` null -> picker. `authErrorInterceptor`
    redirects to the picker on 403 `NO_ORGANIZATION_SELECTED`, and on 401/403
    `MEMBERSHIP_REVOKED` logs out and sets the login tab to Business.
  - i18n: `auth.login.*`, `auth.selectOrganization.*`.

- **GDPR legal consent gate** — `UserProfile.legal` (`LegalStatus`, both defined
  in `auth.service.ts` and exported from this feature's barrel) carries the
  current vs. accepted Terms/Privacy versions, refreshed on every
  `checkSession()`. `authGuard`'s acceptance check and `authErrorInterceptor`'s
  403 `LEGAL_ACCEPTANCE_REQUIRED` branch both redirect to
  `AUTH_ROUTES.legalConsent.fullPath` (`/auth/legal-consent`, `?returnUrl=...`)
  — see the `authGuard` section above and `features/legal/FEATURE.md` for the
  consent screen and the public Terms/Privacy pages themselves, which live in
  that feature folder even though the consent route is mounted under `/auth`.

- **Settings entry** (`features/settings/`) — see that feature's own `FEATURE.md`
  for the "Change password" row; it's gated on `AuthService.getProfile()`'s
  `is_company_managed` flag.

- **i18n** — all new strings live under the `auth.*` namespace (`auth.localLogin.*`,
  `auth.changePassword.*`) plus one `settings.changePassword` string, in both
  `ro.json` and `en.json`. Pre-existing OAuth-related login copy stays under the
  separate `login.*` namespace (unchanged) — the two namespaces coexist on the same
  screen.

### Google login return path per platform

The backend (`issueSessionAndRedirect`, `auth.constants.ts`) picks the redirect target from the `login_origin` cookie set when the login starts:
- **Web:** API redirects to `<FE>/main/cars` with the `access_token` cookie.
- **Android:** `https://localhost/auth/token?token=` (origin `https://localhost`), caught by the Android intent-filter.
- **iOS:** `ro.denhau.hau:///auth/token?token=` (origin `capacitor://localhost` maps to the iOS scheme; `capacitor://` cannot be handed back from the in-app browser). Registered via `CFBundleURLTypes` in `ios/App/App/Info.plist`; `SceneDelegate` forwards `openURLContexts` (and the cold-launch URL via `willConnectTo`, handled by Capacitor's `SceneDelegateProxy`) -> `App` plugin `appUrlOpen` / `getLaunchUrl` -> `AppComponent.handleDeepLink`.
- `handleDeepLink` accepts a URL through `isAuthTokenCallbackUrl` (`shared/utils/auth-callback-url.util.ts`, a hand-written matcher because `new URL()` parses non-special schemes differently): `https://localhost/auth/token`, `ro.denhau.hau:///auth/token` and the defensive `ro.denhau.hau://auth/token`. It then runs `handleOAuthCallback`, closes the in-app browser and navigates to `/main` (or login on failure).

### Backend

- `POST /auth/local-login` — body `{ username, password }` (or legacy `{ email, password }`).
  A username without `@` is looked up by `User.username` (globally unique); with `@` it
  falls back to the legacy `User.email` lookup (`username@login_code`). `companyCode` is
  still accepted for backward compatibility (resolves `username@code` and requires an
  accepted membership in that org) but the UI no longer sends it. Any miss is the same
  generic 401. With a single org it is auto-selected, otherwise the picker. Returns `{ accessToken,
  mustChangePassword }` and sets the `access_token` httpOnly cookie server-side
  (same as the Google OAuth flow). `401` on wrong credentials or a disabled account.
- `POST /auth/change-password` — `JwtAuthGuard`-protected, body `{ currentPassword,
  newPassword }`, empty `200` on success. Enforces `newPassword` ≥ 8 chars with at
  least one letter and one digit server-side too (the frontend check is just for a
  fast inline message). `400` if the account has no password login at all (not
  reachable from this frontend, since the change-password screen is only ever
  linked to from a local-login context); `401` if `currentPassword` is wrong.
- `GET /auth/me` — existing endpoint, now also returns `must_change_password` and
  `is_company_managed` alongside the existing `id`/`google_id`/`email`, always
  present and `false` for a normal Google-identity account.
- **Session context (`ctx`)** — see `/var/www/hau_app/ACCOUNT-CONTEXT.md`. Access and
  refresh JWTs carry `ctx: { type: 'personal' } | { type: 'business', orgId: number | null, orgRole? }`
  (types/decorators in `be/src/common/context/`: `SessionContext`, `@Scope(...)`,
  `@CurrentContext()`). `POST /auth/refresh` takes the ctx from the stored refresh
  token, then re-validates a business ctx against the CURRENT membership before
  re-issuing the access token (`AuthService.revalidateBusinessContext`) — the member's
  current role if the membership is still accepted, or a downgrade to
  `{ type: 'business', orgId: null }` (the org picker state) if it was removed or
  un-accepted, so a session can't keep refreshing with a stale role or access to an
  org it no longer belongs to. **Sliding session:** the refresh token lives 30 days,
  and a successful `/auth/refresh` with a stored token older than 1 day issues and saves a
  new one (`rotateRefreshTokenIfStale`, conditional on the stored token being unchanged, so a
  concurrent logout is never undone). The access token stays 15 min; disabled users are
  refused.
  - `POST /auth/local-login` accepts optional `context` (default `business`); `personal` -> 403
    `LOCAL_LOGIN_BUSINESS_ONLY`. Response also returns `ctx`.
  - `GET /auth/google?context=personal|business` (default personal) stores the choice in the
    short-lived `login_ctx` cookie; the callback reads it. A company-managed account asking for
    personal is redirected to `<FE>/auth/login?error=company_account_personal_login` (no tokens).
  - Business login auto-selects the org when the user has exactly one accepted membership,
    otherwise `orgId: null` (org picker).
  - `POST /auth/context { organizationId }` (business sessions only; personal -> 403
    `PERSONAL_SESSION`, governed by `ALLOW_PERSONAL_BUSINESS_SWITCH` in `auth.constants.ts`;
    no accepted membership -> 403 `NOT_ORG_MEMBER`) returns `{ accessToken, ctx }` and rotates
    the refresh token.
  - `GET /auth/me` returns `ctx` with an extra `orgName` when an org is selected. `/auth/me`, `/auth/logout` and `/auth/change-password` are `allowNoOrg` (a business session without an organization must still be able to load its profile — otherwise `authGuard` fails and the user is bounced back to login: the "black screen" bug of 2026-10-02). The OAuth callback redirects to `<FE>/main/cars` (there is no `/main/overview` route).
- Backend source: `history-auto-utility-be/src/` (not modified as part of this
  frontend-only change — already implemented and live on the dev backend).

- **Org picker as switcher** (`select-organization.component.ts`): also reachable with an organization already active (via the shell's business badge) — it lists the organizations again, shows a Cancel link when `activeOrgId` is set, opens its create form when called with `?create=1`, and after `selectOrganization()` resets + force-refreshes the bootstrap store before navigating to `/main`. Shell/menu/route-scoping notes live in `features/main/FEATURE.md`.

### Known limitations

- The iOS return uses a custom URL scheme, which another installed app could in theory also claim (token interception). The hardened follow-up is Universal Links (an `apple-app-site-association` file on `app.denhau.ro` plus the Associated Domains entitlement). `app.denhau.ro` currently serves the SPA `index.html` for `/.well-known/apple-app-site-association`.

- `/auth/refresh` accepts any correctly signed access token, however old, so with a sliding
  session a leaked old token can keep refreshing while the session stays in use.
- Offline start shows the app, the saved session and the saved garage and trips
  (`core/offline/FEATURE.md`); other page data still needs the network.
- The guard's redirect to the change-password screen only takes effect on the next
  navigation that passes through `authGuard` (i.e. any `/main/**` route change) —
  a user already sitting on a `/main/*` page when their password gets reset
  server-side won't be bounced until they navigate again or reload.
- No rate limiting or lockout messaging on the frontend for repeated failed
  local-login attempts — relies entirely on whatever the backend does.

### Form fields (2026-10-23)

Login (Business tab) and change-password use `<app-form-field>` in projection mode around signal-bound native inputs. They have no `FormsModule` form, so errors are passed through `[error]` (translation key) from `computed()` signals; "required" appears only after the first submit (`submitAttempted`), format errors (too short, needs letter+digit, mismatch) show live. Submit calls `revealInvalidFields(new FormControl(''), host, { extraInvalid })` to scroll/focus the first red field; the submit buttons are no longer disabled by validity. New i18n keys: `auth.localLogin.usernameLabel` / `passwordLabel`.
