# iOS app — handoff and test log

Shared status file for whoever builds and tests the iOS app (the iOS developer and their Claude agent) and for the Claude session that maintains the server and backend. **Read it first. After every test session, update the "Test log" and "Open issues" sections at the end and push them to `develop`.** The other side reads this file to know what works and what doesn't.

Last updated: 2026-12-09, by the server-side Claude session.

---

## 1. What has been done

| When | What | Where |
|---|---|---|
| 2026-12-07 | iOS project regenerated from the Capacitor 8 template with **Swift Package Manager**; CocoaPods removed (no more Podfile or `App.xcworkspace`). Added `SceneDelegate`, minimum iOS 15, display name "HAU". Signing team `735T724P2W` and bundle id `ro.denhau.hau` kept. | FE PR #47 (commit 400f264) |
| 2026-12-04 → 12-09 | Dependency/security upgrade merged to `develop`: Angular 22.2.6, Ionic 9.0.11, **Capacitor 8.6.2** plus all plugins, firebase 13. On the backend: NestJS 12, Prisma 7. | FE 1fa65b1, BE 4488dbe |
| 2026-12-09 | `CapApp-SPM/Package.swift`: `capacitor-swift-pm` 8.5.2 → **8.6.2**, matching the installed `@capacitor/ios`. | FE 161dc89 |
| 2026-12-09 | **Google login fix on iOS.** The backend used to redirect iOS to `capacitor://localhost/auth/token?token=…`. That is the WebView's internal scheme, and the in-app browser can't hand it back to the app, so login got stuck. Now: | BE 4cd4cd3, FE 161dc89 |
| | – Backend: if the login origin is `capacitor://localhost`, it redirects to **`ro.denhau.hau:///auth/token?token=…`**. The company-account error goes to `ro.denhau.hau:///auth/login?error=…`. Android (`https://localhost/...`) and web are unchanged. | `history-auto-utility-be/src/modules/auth/auth.constants.ts` (`mobileReturnBase`), `auth.controller.ts` |
| | – iOS: `Info.plist` registers the URL scheme `ro.denhau.hau` (`CFBundleURLTypes`). `SceneDelegate` forwards it to Capacitor, including cold launch (`CAPSceneDelegateProxy` handles `connectionOptions.urlContexts`). | `ios/App/App/Info.plist`, `SceneDelegate.swift` |
| | – Frontend: `appUrlOpen` → `handleDeepLink` accepts both forms through `isAuthTokenCallbackUrl()`, closes the browser and starts the session. | `src/app/app.component.ts`, `src/app/shared/utils/auth-callback-url.util.ts` |

Full login flow, per platform: `src/app/features/auth/FEATURE.md`.

---

## 2. How to build (Mac, Xcode only — no CocoaPods)

```bash
git checkout develop && git pull
npm ci

# Choose the backend the app talks to:
npx ng build --configuration development      # -> https://dev.denhau.ro/api  (has the login fix)
npx cap sync ios

# or test (only once the server side has deployed the fix to test — check the log below):
# npm run build:test && CAP_WEB_DIR=www-test npx cap sync ios
```

Then open **`ios/App/App.xcodeproj`** (not the old `.xcworkspace`), select the device and Run.

Notes:
- `src/environments/firebase.json` and `relay.json` are gitignored. Copy them from the `*.example.json` files or get them from Denis. With empty placeholders the app runs, but push notifications and the navigation relay won't work.
- **Prod (`app.denhau.ro`) does NOT have the login fix yet.** A build pointed at prod will get stuck after Google login until the next release.
- If `cap sync` modifies `ios/App/CapApp-SPM/Package.swift`, that's expected (it is managed by the Capacitor CLI). Commit it.

---

## 3. What to test (checklist)

Mark each item ✅ / ❌ / ⚠️ in the Test log, with a short note.

1. **Google login** (the main fix). Tap "Continue with Google", choose the account. Expected: the in-app browser closes by itself and you land in the app, logged in.
   - Also test it with the app closed completely (cold start), from the login screen.
   - If it fails, note what stays on screen and the Xcode console lines containing `appUrlOpen`, `ro.denhau.hau` or `auth/token`.
2. **Company login** (username/password), and the error when a company account tries a personal login. It should return to the login screen with the message.
3. **Session persists** after killing and reopening the app (secure-storage plugin 0.14).
4. **Photos:** camera and gallery when adding a car, a document or a journal photo.
5. **Opening documents/PDFs** in the in-app browser.
6. **Keyboard** in forms (inputs not covered), **status bar** and **safe areas** (notch, home indicator), **haptics**.
7. **Push notifications.** Probably not working yet on iOS (see open issues). Check whether permission is requested and whether the FCM/APNs token reaches the backend.
8. General navigation, tab bar, back gestures, dark theme.
9. **Share MyBMW charging export into HAU (new, needs the Xcode step below).** In the MyBMW app export "Istoric încărcare" (.xlsx), tap share and choose **HAU** (or "Open in" > HAU). Expected: HAU opens on "Import from MyBMW", shows the file summary (sessions, period, car), preselects the matching electric/plug-in hybrid car (or asks which one), **Continue** shows the import preview, importing lands on that car's History.
   - Test warm (app in background) and cold (app killed), and logged out (should log in first, then continue).
   - If HAU does not appear in the share sheet, note the file type MyBMW shares (UTI/extension) in the log.
   - Needs a backend with the `identify` endpoint (dev has it once deployed).
   - **Manual Xcode step (once):** `SharedFilePlugin.swift` and `MainViewController.swift` (new, in `ios/App/App/`) are not in `project.pbxproj`. In Xcode: right click the `App` group > Add Files to "App"... > select both, tick target "App". Then `SceneDelegate.swift` (already edited) compiles against them. `Info.plist` already has the document types.

---

## 4. Known open issues (not done yet)

- **Push on iOS — unverified, probably incomplete.** In the project there is no `GoogleService-Info.plist`, no `.entitlements` file (Push Notifications capability / `aps-environment`), and no `CODE_SIGN_ENTITLEMENTS` in `project.pbxproj`. Also check:
  - whether an APNs key is uploaded in the Firebase console;
  - whether the token obtained on iOS (via `@capacitor/push-notifications` it is an APNs token, not an FCM token) is accepted by the backend, which sends through Firebase.

  To investigate on the Mac.
- **Universal Links (more secure than a custom scheme)** — not set up. A custom scheme can in theory be claimed by another installed app. A hardened version needs:
  - `apple-app-site-association` served as JSON on `app.denhau.ro` (server side — tell Denis's agent; today it returns the SPA's index.html);
  - the Associated Domains capability (`applinks:app.denhau.ro`) in the iOS project;
  - a backend change to redirect to `https://app.denhau.ro/auth/token`.

  Not urgent.
- Prod doesn't have the fix until the next release.

---

## 5. Test log  ← iOS developer / agent: fill this in after every test session

<!--
Format per session (newest at the top):

### YYYY-MM-DD — <name>, device <model / iOS version>, build <commit hash>, backend <dev|test|prod>
| # | Item | Result | Note |
|---|---|---|---|
| 1 | Google login (warm) | ✅/❌/⚠️ | ... |
| 1b | Google login (cold start) | | |
| 2 | Company login + error | | |
| ... | | | |

**Changes made in the iOS project during testing:** (files + why; commit hash)
**Requests for the server side (backend/nginx):** (exactly what you need and why, with logs or exact URLs)
-->

_No test session recorded yet._

### Pending device check: location permission feedback (new plugin `capacitor-native-settings`)

- `npx cap sync ios` (and `android`) is needed: new plugin `capacitor-native-settings` 8.x. On device: deny location for HAU, tap "Use my current location" in a trip expense/memory -> "Location permission is off for HAU." + "Open settings" must open HAU's page in iOS Settings; also check the iOS case where the permission prompt is shown only once (after "Don't Allow" the OS never re-prompts) and Location Services switched off globally ("Location is turned off on your phone").

### Pending device check: trip expense location (new plugin)

- New plugin `@capacitor/geolocation` (8.x) was added for the Trips expense panel; `npx cap sync ios` is needed before building.
- New `Info.plist` key `NSLocationWhenInUseUsageDescription` ("Used to pre-fill the place and currency of trip expenses."). To verify on device: opening "Add expense" in a trip asks for location permission once; denying it leaves the form usable (empty location field with a quiet hint).

---

## 6. Requests for the server side

Short list of things the iOS side needs from the backend/server. The server-side agent marks them `[x]` once done, with the commit.

- [ ] _(empty)_
