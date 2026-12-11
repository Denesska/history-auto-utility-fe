# App update popup (native app)

## Functionality

- In the Android and iOS apps (never in the browser), a popup tells the user when a newer version of the app is available in the store: "A new version is available".
- It appears only when the store really has a newer build than the one installed, so users are never sent to a store page that does not offer the update yet.
- "Update" opens the app's store page. "Later" closes the popup; the user is reminded again after 24 hours, or sooner if an even newer version is released in the meantime.
- The popup never blocks the app and can always be dismissed.
- It is checked when the app starts and when it returns from the background (at most once every 6 hours).
- Nothing is shown if the app was not installed from the store (test/pilot builds installed manually) or is not published yet.

## Implementation

- `app-update.service.ts` (`AppUpdateService`, root): no-op unless `DeviceContextService.isNative`. Calls `AppUpdate.getAppUpdateInfo()` from `@capawesome/capacitor-app-update` (8.1.1); popup only on `UPDATE_AVAILABLE`. All errors are swallowed (`console.debug`).
- Version id = `availableVersionCode` (Android) / `availableVersionName` (iOS). Snooze is `{version, until}` in localStorage (`hau.appUpdate.snooze`); a different available version ignores it. An in-flight flag prevents two popups at once.
- Popup is an Ionic `AlertController` alert (same mechanism as other confirm dialogs), texts under `appUpdate.*` in en/ro/ru, loaded via `selectTranslate`.
- "Update" calls `AppUpdate.openAppStore()` (the Play in-app update flow is deliberately not used). On iOS it needs the numeric Apple ID: set `IOS_APP_STORE_ID` in the service; while empty the check is skipped on iOS.
- Wiring: `AppComponent.ngOnInit` (native branch) calls `check()` at startup and `checkThrottled()` on the Capacitor `App` `resume` event (6h throttle, in memory).
- Why store-based and not comparing against the backend `/version` endpoint: right after a release the store lags behind, so users would be pushed to a store without the update.
- Limitations: needs a native rebuild plus a store release to take effect; the Play API only works for installs from Google Play; iOS needs the app published on the App Store. The web-side `VersionService` / `<app-build-info>` "update available" label is separate and unchanged.
