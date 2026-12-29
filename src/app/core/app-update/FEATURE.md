# App update screen (native app)

## Functionality

- In the Android and iOS apps (never in the browser), the app tells the user to update when a newer version has been published.
- **Update available:** "A new version is available" with "Later" and "Update". "Later" postpones it for 24 hours, unless an even newer version is published or an administrator reminds the user again.
- **Update required:** used when the installed version is older than the minimum the administrator set. The screen has only "Update" and cannot be closed by Back or by tapping outside.
- "Update" opens the app's page in the store.
- It is checked when the app starts, when it returns from the background (at most every 15 minutes) and when an update reminder notification arrives or is tapped.
- If the check fails (no internet, server error) nobody is ever locked out.
- On iOS no screen is shown until the app is published on the App Store.

### At every store release
1. Build with a higher version code than the previous release, with the version name equal to the app's version, and upload it to the store.
2. Wait until the store really offers the new version.
3. In Admin → App updates, set the published version (and build). Set a minimum only if older apps no longer work.
4. Optionally press "Remind all".

Updating the website or the server does **not** update the phone app: the screens of the app are packaged inside it.

## Implementation

- `app-update.service.ts` (`AppUpdateService`): no-op unless native. Asks two sources and records nothing locally except the "Later" snooze:
  - the store, `AppUpdate.getAppUpdateInfo()` (`@capawesome/capacitor-app-update`, behind the `APP_UPDATE_PLUGIN` token), which fails for apps not installed from Play;
  - the backend, `POST /version/check` with platform, installed version/build and what the store answered. It answers `up-to-date` / `available` / `required` from the `app_releases` table.
- Screen: `required` only from the backend; `available` from either source. A required screen is lifted only by a real backend answer. The 15-minute resume throttle starts only after the backend answered.
- Snooze (`hau.appUpdate.snooze`): `{server, store, at, until}`; ignored for a newer release on either source, when the backend's `remindAt` is later than `at`, or after a reminder push.
- Back: the required alert carries `BLOCKING_OVERLAY_CLASS` (skipped by `OverlayBackService`) and the service swallows `ionBackButton` at priority 101.
- `client-info.ts`: installed version/build (`App.getInfo()`), also sent on every request as `X-Client-Version` / `X-Client-Build` (`auth-token.interceptor.ts`).
- Push: `AppComponent` handles `data.type === 'APP_UPDATE'` (tap and foreground).
- Backend (`history-auto-utility-be/src/modules/app-version/`): public `POST /api/version/check` (token optional; logs one `AppVersionCheck` line), `app_releases` and `app_installations` tables (`prisma/sql/2026-12-29-app-update.sql`), admin endpoints under `/api/admin/app-updates`. Build numbers are compared when both sides have one, otherwise version names.
- iOS: set `IOS_APP_STORE_ID` (numeric Apple ID) once published. There is no iOS push yet.
- Limitations: app builds released before 2026-12-29 only know the store check, so the backend's "published" and "required" settings do not reach their screen. `app_installations` keeps one entry per user and platform (the last device used).
