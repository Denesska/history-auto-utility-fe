# iOS app — handoff and test log

Shared status file for whoever builds and tests the iOS app (the iOS developer and their Claude agent) and for the Claude session that maintains the server and backend. **Read it first. After every test session, update the "Test log" and "Open issues" sections at the end and push them to `develop`.** The other side reads this file to know what works and what doesn't.

Last updated: 2026-12-15, by the iOS-side Claude session (first Simulator test session).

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

# App Store build (prod backend): ALWAYS this configuration, never plain `production` + a local relay.json.
# npm run build:ios:appstore && npx cap sync ios      # = ng build --configuration production,ios-appstore
```

Then open **`ios/App/App.xcodeproj`** (not the old `.xcworkspace`), select the device and Run.

**Release version:** package.json is the source of truth. Run npm run sync:ios:version after a release version bump and commit the resulting project.pbxproj alongside package.json. npm run build:ios:appstore also checks/synchronizes both App marketing versions automatically. Before submitting manually, confirm the archive marketing version equals the intended release version (do not publish the old hardcoded 1.0). CURRENT_PROJECT_VERSION remains independent: choose a unique App Store Connect build number above the last upload; never reset it or derive it from marketing version. Future CI may pass MARKETING_VERSION and CURRENT_PROJECT_VERSION explicitly to xcodebuild.

Notes:
- `ios/App/App/GoogleService-Info.plist` (Firebase iOS config, project `denhau-16612`) is gitignored, like Android's `google-services.json`. Get it from the Firebase console (iOS app `ro.denhau.hau`) or from Vlad. Without it the app builds and runs (a build step prints a warning) but push is off.
- `src/environments/firebase.json` and `relay.json` are gitignored. Copy them from the `*.example.json` files or get them from Denis. With empty placeholders the app runs, but push notifications and the navigation relay won't work.
- **The navigation relay is a private feature (2026-12-18):** every public build (`production` web, `android-play`, `ios-appstore`) swaps `relay.json` for the empty `relay.example.json`, so it is off there whatever the local file holds. Only `npm run build:private-relay` keeps it.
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
7. **Push notifications.** Working on dev (see open issues). With the app closed, have another account share a car: the push arrives and tapping it opens the invitation.
8. General navigation, tab bar, back gestures, dark theme.
9. **Share MyBMW charging export into HAU (new, needs the Xcode step below).** In the MyBMW app export "Istoric încărcare" (.xlsx), tap share and choose **HAU** (or "Open in" > HAU). Expected: HAU opens on "Import from MyBMW", shows the file summary (sessions, period, car), preselects the matching electric/plug-in hybrid car (or asks which one), **Continue** shows the import preview, importing lands on that car's History.
   - Test warm (app in background) and cold (app killed), and logged out (should log in first, then continue).
   - If HAU does not appear in the share sheet, note the file type MyBMW shares (UTI/extension) in the log.
   - Needs a backend with the `identify` endpoint (dev has it once deployed).
   - **Done 2026-12-15, no longer needed.** Manual Xcode step (once): `SharedFilePlugin.swift` and `MainViewController.swift` (new, in `ios/App/App/`) are not in `project.pbxproj`. In Xcode: right click the `App` group > Add Files to "App"... > select both, tick target "App". Then `SceneDelegate.swift` (already edited) compiles against them. `Info.plist` already has the document types.

---

## 4. Known open issues (not done yet)

- **Push on iOS — app side done 2026-12-19, backend done 2026-12-29 (section 6); works end to end on dev since 2026-12-30.** The app has the Push Notifications capability (`App.entitlements`, `aps-environment`), Firebase Messaging 13.3 through SPM, and `AppDelegate.swift` swaps the APNs token for an FCM token, so the backend gets the same kind of token as on Android. `push-notifications.service.ts` registers it with platform `IOS`; tapping a notification opens its page on iOS too. Swizzling is off (`FirebaseAppDelegateProxyEnabled` = NO in `Info.plist`). An APNs key (Sandbox & Production, team scoped) was created by Vlad; it is uploaded in Firebase project `denhau-16612` (Cloud Messaging > Apple app configuration). Since then, tapping a "car shared with you" notification opens the car with a full-screen accept/refuse layer: the tap opens the right page on the iPhone XS (2026-12-30, build b711619).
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

### 2026-12-30 — Vlad + Claude, iPhone XS, builds fd7789a (0.6.6, develop) and b711619 (feature/apple-login), backend dev

Checked on the phone by Vlad; builds, signing and server checks by Claude.

| # | Item | Result | Note |
|---|---|---|---|
| 7 | Push: notification arrives | ✅ | Firebase project `denhau-16612`, `aps-environment` = development. |
| 7 | Push: tapping it | ✅ | On fd7789a it opened an empty page with a back button. Fixed by 27e19e7: on b711619 it opens the right page. |
| – | Sharing trip photos | ✅ | Reported as "seems to work". One photo, several photos, WhatsApp, cancelling and airplane mode were not reported one by one. |
| – | Sign in with Apple: build | ✅ | `AppleSignInPlugin.swift` compiles without changes; the app is signed with both `aps-environment` and `com.apple.developer.applesignin`. |
| 7.4 | Sign in with Apple: login | ✅ | Native sheet, tested by Vlad on b711619 after the backend was put on dev. |
| 7.4 #3, #5, #6, #7 | Repeat login; closing the sheet; Apple with the email of an existing Google account; Hide My Email | ✅ | Reported together as "all seem to work". |
| 7.4 #10 | Delete an account made with Apple | ✅ | Same report. Vlad then got an email from Apple that seems to confirm the revocation; the server log ("Apple token revoked") was not checked. |
| 7.4 #4, #13, #14, #15 (web) | Still signed in after a full close; button with the internet off; Google login; Apple login on `dev.denhau.ro` in a browser | ✅ | Reported together as "all seem to work". |
| 7.4 | Other rows (#1, #2 details, #8, #9, #11, #12, #15 on Android) | not reported | |
| – | Sign in with Apple: dev server | ✅ | `/api/auth/apple/status` returns `native: true, web: true`; the challenge returns 200; the web flow redirects to Apple with `ro.denhau.hau.web` and the dev callback, and Apple shows its login page. |

**Changes made in the iOS project during testing:** `Package.resolved` now includes `ion-ios-filesystem` 2.0.1, which `@capacitor/filesystem` needs (added by Xcode).

**Apple Developer account (Vlad):** Services ID `ro.denhau.hau.web` and the key are created; the sender domain and email address pass SPF for Hide My Email.

### 2026-12-15 (fifth session) — Vlad + Claude, iPhone 18 Pro **Simulator** / iOS 27.0, build df2261e (0.6.4), backend dev

| # | Item | Result | Note |
|---|---|---|---|
| – | Photo on a trip memory | ✅ | Storage preflight 204, `PUT` 200; the photo shows in the memory. |
| 5 | Documents/PDF: upload and view | ✅ | PDF attached from Files and uploaded; **Open** shows it in the in-app browser. |
| – | Date/time fields left-aligned | ✅ | Add memory and Add document. |
| – | Storage CORS on test | ❌ | Not set yet: a preflight to `hau-test-uploads` returns 403 for both app origins. On `hau-dev-uploads` both return 204. Prod was not checked. |

Not tested: the new "photo did not upload" messages (uploads no longer fail on dev), receipt photos, maintenance attachments, the map picker header.

**Test data added on dev:** on the BMW i3, one memory with a photo in trip "TEST", and one Registration Certificate with a PDF.

### 2026-12-15 (fourth session) — Vlad + Claude, iPhone 18 Pro **Simulator** / iOS 27.0 and iPhone XS ("Open settings", checked by Vlad), build c8e6f48 (develop with 0.6.2), backend dev (Trips) and test

| # | Item | Result | Note |
|---|---|---|---|
| – | Merged develop against test | ⚠️ | Builds and starts; garage and imported charges load. Trips shows "Couldn't load your trips" because test has no Trips API yet (`/api/trip/car/1` returns 404; dev returns 401 without a login). The rows below are on dev. |
| – | Trips: create, add expense, finish | ✅ | 12.50 RON converted to EUR. |
| – | Trip location: allowed | ✅ | "Use my current location" filled in Bucharest (simulated position) and switched the currency to RON. Permission was granted from the command line after the denial. "Pick on map" works. |
| – | Trip location: denied | ✅ | iOS prompt with our text appears only on "Use my current location", not when the form opens. After "Don't Allow": "Location permission is off for HAU." + "Open settings"; the form keeps its values. |
| – | "Open settings" | ✅ on iPhone XS | Opens HAU's own page in Settings. After going back to HAU, "Use my current location" works. In the Simulator it opens the main Settings list instead; that is not an app bug. |
| – | Photo on a trip memory | ❌ | The memory is saved without its photo. Storage preflight returns 403 on dev too; see section 6. |

Not tested: receipt scan, fuel expenses, trip sharing, trip story, Location Services switched off globally, tapping "Use my current location" again while still denied.

**Issues found (not fixed):**
1. **Trips hides failed photo uploads, on every platform.** `_afterSave` in `trip-moment-panel.component.ts` and `trip-expense-panel.component.ts` runs the same `done` on error as on success: no message, and the draft with the photo is discarded. Seen with a memory; the receipt code is the same but was not run.
2. Minor: the "Pick on map" title and buttons are hard to read over the light map; date and time values are centred while other fields are left-aligned.

**Test data left on dev:** a BMW i3 with one finished trip, "TEST" (one expense, one memory).

### 2026-12-15 (third session) — Vlad + Claude, iPhone 18 Pro **Simulator** / iOS 27.0 and iPhone XS (items 1b, 6 and 6b, checked by Vlad), build a94b1ef, backend test

| # | Item | Result | Note |
|---|---|---|---|
| 1b | Google login (cold start) | ✅ | Logged out, closed HAU completely, reopened and signed in. |
| 6 | Keyboard over the field | ✅ on iPhone XS | Nickname in Add vehicle scrolls above the keyboard. |
| 5 | Viewing a PDF | ✅ Simulator | The PDF was uploaded from the website, because uploading from iOS is still blocked (see section 6). **Open** shows it in the in-app browser. **Download** opens the same viewer instead of saving; the file can be saved from the viewer's share button. |
| 6b | Haptics | ✅ on iPhone XS | |
| 9 | Share MyBMW export | ✅ Simulator, with a made-up export | The test file follows the layout the backend parser expects (not a real MyBMW export; that is still to be tried). Share with HAU open and fully closed, car matched, missing kWh/cost estimated, session without energy skipped, import, and a second file with duplicates marked "Already imported". A spreadsheet that is not from MyBMW gives a clear error. Found and fixed issue 5. |
| – | Dialogs with Android (`md`) styling | ⚠️ fixed below | Sample dialog in a browser, not a real Android device. BMW theme: message text 5.9:1. Dark theme: 3.05:1, down from 3.9:1 before a94b1ef. |

**Issues found:**
1. **Import screen title and close button hidden** behind the shared header, because the routed page used `<app-fullscreen-panel>`. Fixed: the screen now uses the shared header. Checked in the Simulator with a cold-start share.
2. **Dim message text in dark `md` dialogs.** Fixed: `--ion-color-step-550` and `-600` are lighter in `ionic-dark-md`; message text now measures 5.04:1 in the same browser check. Other secondary text using these shades gets lighter too. Still to check on a real Android device.
3. **The app icon was still the default Capacitor one.** Fixed: `AppIcon-512@2x.png` is now made from `assets/icon.svg` (the Android artwork) as a full square without transparency, since iOS rounds the corners. Checked on the Simulator's home screen.
4. **The launch screen showed the default Capacitor logo.** Fixed: a small HAU logo centred on the system background (`Splash.imageset`, `LaunchScreen.storyboard`), so it follows light and dark mode. Checked on a fresh install in both. iOS caches launch screens, so after an update the old or a blank one can show until the app is reinstalled or the phone restarted.
5. **History was empty right after a shared MyBMW import**, until the app reloaded its data. The share screen did not refresh the loaded records. Fixed in `bmw-share-import.component.ts`; this also applies to Android.

**Test data left on test:** car "TEST BMW" (BMW i3, made-up VIN) with 4 imported charges, and a PDF on the "TEST iOS" document.

### 2026-12-15 (follow-up) — Vlad + Claude, iPhone 18 Pro **Simulator** / iOS 27.0 and iPhone XS (camera only), build 8b51a0a + the fixes below, backend test

Fixes for issues 2, 3 and 4 of the session below.

| Issue | Result | Note |
|---|---|---|
| 2. Camera permission | ✅ on iPhone XS | `NSCameraUsageDescription` added to `Info.plist`. Camera opens and the photo appears in the Add vehicle form. |
| 3. Alerts in dark mode | ✅ | `variables.scss` selectors now match Ionic's mode class on `<html>` (`.ios body.dark`, same for `md` and `bmw`). Checked in dark and light on iOS. **This also changes Android and web**, where the same selectors never matched; please check a dialog in dark and BMW themes there. |
| 4. Keyboard over the field | ✅ | `core/device/reveal-focused-field.ts`, iOS native only. Checked in Add vehicle: Make, Model, Nickname, and moving to License plate with the keyboard open. |

### 2026-12-15 — Vlad + Claude, iPhone 18 Pro **Simulator** / iOS 27.0, build bac32d5 (Debug), backend test

Planned against dev, but `dev.denhau.ro` returned 502, so the build was pointed at test. Test has the login fix. No real device was used.

| # | Item | Result | Note |
|---|---|---|---|
| 1 | Google login (warm) | ✅ | In-app browser closed by itself, landed in the app on the consent screen, then Garage. |
| 1b | Google login (cold start) | not tested | |
| 2 | Company login + error | not tested | Needs a company test account. |
| 3 | Session persists | ✅ | Still logged in after terminating and reopening the app. |
| 4 | Photos: gallery | ✅ | Photo picked from the library, saved with a new car and shown on the car page. |
| 4b | Photos: camera | ⚠️ not testable in the Simulator | `Info.plist` has no `NSCameraUsageDescription`; see issue 2 below. |
| 5 | Documents/PDF | ❌ | Document saved, but the PDF upload failed twice; see issue 1. Viewing a PDF is therefore untested. |
| 6 | Keyboard | ⚠️ | Focused field stays hidden behind the keyboard until you type; see issue 4. |
| 6b | Status bar, safe areas | ✅ | On the screens visited. Haptics not testable in the Simulator. |
| 7 | Push | not tested | |
| 8 | Navigation, tabs, back swipe, theme | ⚠️ | All work, and auto theme follows iOS. Alerts are unreadable in dark mode; see issue 3. |
| 9 | Share MyBMW export | not tested | The Xcode step is done (see changes below). |

**Issues found:**
1. **Document upload fails on iOS.** The app shows "The document was saved, but its file could not be uploaded". The API preflight succeeds; the next cross-origin preflight (the presigned storage `PUT`) gets **403** in the WebKit log. Likely cause: the storage bucket's CORS rules don't allow `capacitor://localhost`. Maintenance attachments use the same `UploadService`, so they are probably affected too. See section 6.
2. **Camera: `NSCameraUsageDescription` is missing**, while "Take photo" uses `<input capture="environment">`. iOS normally terminates an app that opens the camera without this key. Not reproduced; to confirm on a device after adding the key.
3. **Alerts unreadable in dark mode** (near-white text on white, e.g. "No mileage entered" when adding a car). Likely cause: `variables.scss` uses `body.dark.ios`, but Ionic puts the `ios` class on `<html>`, so `--ion-color-step-100` is never set and the alert falls back to `#f9f9f9`. `.ios body.dark` should match; `body.dark.md` has the same pattern.
4. **Keyboard covers the focused field** (Add vehicle: Make, Model, Nickname). On focus the page jumps to the top; it scrolls to the field only on the first keystroke. Cause not investigated.
5. Minor: document detail has no side margins on a phone; the vehicle shows as "Dacia Logan · null" in Edit Document when the car has no plate; the Journal tab does nothing, with no feedback, when the garage is empty.

**Changes made in the iOS project during testing:** `SharedFilePlugin.swift` and `MainViewController.swift` added to the App target in `project.pbxproj` (the manual Xcode step from item 9 is no longer needed); `Package.resolved` updated to `capacitor-swift-pm` 8.6.2; `CapApp-SPM/Package.swift` regenerated by `cap sync` with the geolocation and native-settings plugins. The latest `develop` (625935f) builds with these changes, but was not itself tested.

**Build note:** `npx ng build` alone fails on a clean checkout because `src/environments/build-info.ts` is generated. Run `npm run generate-firebase-sw && npm run generate-build-info` first.

**Test data left on test:** one car, "TEST iOS" (Dacia Logan), with one Registration Certificate, in the account used for the login.

### Pending device check: location permission feedback (new plugin `capacitor-native-settings`)

- `npx cap sync ios` (and `android`) is needed: new plugin `capacitor-native-settings` 8.x. On device: deny location for HAU, tap "Use my current location" in a trip expense/memory -> "Location permission is off for HAU." + "Open settings" must open HAU's page in iOS Settings; also check the iOS case where the permission prompt is shown only once (after "Don't Allow" the OS never re-prompts) and Location Services switched off globally ("Location is turned off on your phone").

### Pending device check: trip expense location (new plugin)

- New plugin `@capacitor/geolocation` (8.x) was added for the Trips expense panel; `npx cap sync ios` is needed before building.
- `Info.plist` key `NSLocationWhenInUseUsageDescription`. To verify on device: opening "Add expense" in a trip asks for location permission once; denying it leaves the form usable (empty location field with a quiet hint).

### Pending device check: permission texts and photo metadata (privacy policy 2026-12-18)

- New `Info.plist` texts: `NSLocationWhenInUseUsageDescription` ("HAU uses your location only when you ask for it (Use my current location, the map or the Live screen) ...") and `NSCameraUsageDescription` (vehicles, documents, invoices, receipts, identity documents, trip memories). Check that the iOS prompts show them. They are English only (no `InfoPlist.strings` yet).
- Location is read ONLY after a tap: scanning a receipt must NOT show the location prompt any more.
- Trip memory photos and receipts are uploaded without EXIF (incl. GPS): add a memory photo taken with location on, save, download it from the trip and check it has no GPS metadata. A HEIC the WebView can't decode fails with the usual "photo did not upload" message instead of being uploaded with its metadata.

### Pending device check: sharing trip photos (new plugins)

- `npx cap sync ios` is needed: `@capacitor/share` and `@capacitor/filesystem` 8.x (already listed in `CapApp-SPM/Package.swift`; Xcode resolves the packages).
- `@capacitor/filesystem` uses file timestamp metadata while operating within the app cache for photo sharing. `App/PrivacyInfo.xcprivacy` is included in the App target Resources and declares the Apple-approved `NSPrivacyAccessedAPICategoryFileTimestamp` reason `C617.1`. Before submitting, archive in Xcode and confirm `App.app/PrivacyInfo.xcprivacy` is present and `plutil -lint` passes; review Xcode's aggregate privacy report and App Store Connect data disclosures separately for actual SDK/app practices. The required-reason declaration does not replace those disclosures.
- *2026-12-30, iPhone XS:* sharing seems to work (Vlad, build b711619); the individual cases below were not reported separately.
- To verify on device: in a trip with photos, "Share photos" -> WhatsApp (several images arrive as images, not links); share one photo from the full-screen viewer; cancel the share sheet (no error); airplane mode gives the offline message.

---

## 6. Requests for the server side

Short list of things the iOS side needs from the backend/server. The server-side agent marks them `[x]` once done, with the commit.

- [ ] **Allow the iOS origin in the storage (R2) bucket CORS rules:** origin `capacitor://localhost`, method `PUT` (plus `GET`/`HEAD` if files are fetched from the app), header `Content-Type`. Seen on test and dev on 2026-12-15 (preflight 403); please check prod too. *Server side, 2026-12-15:* the same problem blocks Android APK uploads (origin `https://localhost`). Our R2 API key can't change CORS, so the owner has to add it in the Cloudflare dashboard on `hau-dev-uploads`, `hau-test-uploads` and the prod bucket. The origins are `capacitor://localhost` and `https://localhost`, the methods `PUT`, `GET` and `HEAD`, and the header `Content-Type`. *iOS side, 2026-12-15 16:27:* **dev works** (uploads tested in the app). **Still to do: `hau-test-uploads`** (preflight 403 for both origins) and the prod bucket (not checked).
- [x] **Put the Sign in with Apple backend on dev (2026-12-30).** Done the same day: `https://dev.denhau.ro/api/auth/apple/status` returns `native: true, web: true`. Prod still returns 404.
- [x] **Push on iOS (2026-12-19):** the app now sends `POST /notifications/push-token` with `platform: "IOS"` and an **FCM** token (not an APNs one).
  1. Add `IOS` to `enum PushPlatform` in `schema.prisma` (+ migration); today the DTO rejects it with 400.
  2. In `push.service.ts` `sendToUser`, also send to `IOS` tokens. Same content as Android (`notification` + `data`) works; add `apns: { payload: { aps: { sound: 'default' } } }` if a sound is wanted. Tapping opens the page from `data.type` / `data.payload`, as on Android.
  3. Confirm the server sends through Firebase project **`denhau-16612`** (the one the iOS app is registered in), with `FIREBASE_SERVICE_ACCOUNT_PATH` set on dev, test and prod. Tokens from another project fail with `mismatched-credential`.
  4. Check the APNs key is uploaded in that project (see section 4).

  *Server side, 2026-12-29:* 1 and 2 are done in `develop` (SQL: `prisma/sql/2026-12-29-push-platform-ios.sql`, applied on dev only), with the default sound; "please update" reminders reach iOS too. 3: **prod uses `denhau-16612`; dev and test still use the old project `history-auto-utility-4a169`**, so iOS pushes sent from them fail until the owner puts a `denhau-16612` service account there. *2026-12-30:* dev now uses `denhau-16612` and 4 is done; **test is still on the old project**. Without the key the backend log says `messaging/third-party-auth-error`.
- [x] **Deploy a backend with the Trips API to test:** `https://test.denhau.ro/api/trip/car/1` returns 404 (2026-12-15), so Trips cannot load there. *Done 2026-12-15 15:51:* test now runs develop with Trips, trip sharing and the photo-upload error messages. `/api/trip/car/1` returns 401 without a login. Photo uploads from the apps still need the R2 CORS change in the Cloudflare dashboard (owner).
- [x] **`dev.denhau.ro` returns 502** for the site and for `/api/auth/google` (2026-12-15, from 10:26 CET). The dev servers were deliberately stopped for a while that day. They are back up: the site and `/api/version` return 200.

---

## 7. Sign in with Apple (branch `feature/apple-login`)

Native system sheet through a small local plugin, `ios/App/App/AppleSignInPlugin.swift` (no new
package). It was written without a Mac, but **it compiles and signs without changes** (Xcode, 2026-12-30, build b711619). Signing in works on the iPhone XS against dev (Vlad, 2026-12-30); rows 3 to 7, 10, 13, 14 and 15 (web only) of 7.4 pass too, the other rows are still open.
The project already contains the file, its registration in `MainViewController.swift`, and
`ios/App/App/App.entitlements` with `com.apple.developer.applesignin` (+ `CODE_SIGN_ENTITLEMENTS`).
The entitlements file has **both** `aps-environment` (push) and `com.apple.developer.applesignin`:
keep both. This branch contains everything in `develop` as of 2026-12-30, so one build from it covers
push, the car invitation screen and Sign in with Apple.

The button stays hidden until the backend you point at has the variables below and the database
update applied.

### 7.1 Apple Developer account (team `735T724P2W`, Account Holder or Admin)

1. **Identifiers > App ID `ro.denhau.hau`**: enable **Sign in with Apple**, "Enable as a primary App ID".
2. **Identifiers > + > Services IDs** (web and Android): e.g. identifier `ro.denhau.hau.web`. Enable
   Sign in with Apple > Configure:
   - Primary App ID: `ro.denhau.hau`
   - Domains: `api.denhau.ro`, `dev.denhau.ro`, `test.denhau.ro`
   - Return URLs (exact):
     - `https://api.denhau.ro/api/auth/apple/callback`
     - `https://dev.denhau.ro/api/auth/apple/callback`
     - `https://test.denhau.ro/api/auth/apple/callback`

   No file has to be uploaded to the servers. Each return URL must equal that backend's
   `API_BASE_URL` + `/api/auth/apple/callback`.
3. **Keys > +**: name e.g. "HAU Sign in with Apple", tick **Sign in with Apple** > Configure >
   primary App ID `ro.denhau.hau`. Register and **download the `.p8` file: it can be downloaded only
   once**. Note its Key ID.
4. **Services > Sign in with Apple for Email Communication > Configure**: register the domain and the
   sender address HAU sends mail from (ask the owner for the `MAIL_FROM` value) and check that the
   SPF check passes. Without this, mail to Hide My Email users is rejected.

### 7.2 Xcode

- Target **App > Signing & Capabilities**: "Sign in with Apple" must be listed (it comes from the
  entitlements file). With automatic signing, Xcode updates the provisioning profile; if signing
  fails, check step 7.1.1.
- `npm ci`, build the web app, `npx cap sync ios`, then build and run.

### 7.3 What to hand to the owner

| Variable | Value |
|---|---|
| `APPLE_TEAM_ID` | `735T724P2W` |
| `APPLE_KEY_ID` | Key ID from 7.1.3 |
| `APPLE_PRIVATE_KEY` | contents of the `.p8` file (one line, line breaks written as `\n`) |
| `APPLE_BUNDLE_ID` | `ro.denhau.hau` |
| `APPLE_SERVICES_ID` | the identifier from 7.1.2 |

**The `.p8` file is a secret.** Never put it in git, in a chat, in an email or in this file. Hand it
over through a shared vault of a password manager, a one-time secret link sent separately from its
password, or in person. Alternatively the owner downloads it: whoever downloads keeps the only copy.

### 7.4 Test checklist

Use a real device with an Apple ID that has two-factor authentication. To repeat a "first time":
iOS Settings > your name > Sign in with Apple > HAU > Stop Using Apple ID.

| # | Test | Expected |
|---|---|---|
| 1 | Login screen, light and dark | "Continue with Apple" under "Continue with Google", same size; black in light, white in dark |
| 2 | First login, "Share My Email", an email HAU doesn't know | Apple sheet with name and email; consent screen (terms/privacy), then an empty garage; name is right |
| 3 | Log out, log in with Apple again | Shorter sheet (no name/email question); same account, same data, name kept |
| 4 | Kill the app, reopen (cold start) | Still logged in. Then log out, kill, reopen and sign in: works |
| 5 | Tap the button, then close the sheet | Back on the login screen, **no error**, button usable again |
| 6 | An existing Google account, then Apple with the **same** email shared | Lands in the existing account with its cars; afterwards both buttons open it |
| 7 | Hide My Email (with an Apple ID whose email has a HAU account) | A **new, empty** account with a `…@privaterelay.appleid.com` address (by design) |
| 8 | Account made with Apple (shared email), then Google with that email | Same account and data |
| 9 | Company login (username/password) on the Business tab | Unchanged |
| 10 | Settings > delete account (type the account email) | Account deleted; in iOS Settings > Sign in with Apple, HAU is **gone**. Ask the owner to check the server log for "Apple token revoked" |
| 11 | Log in with Apple after deleting | A new account; Apple asks for name and email again |
| 12 | iOS Settings > Stop Using Apple ID while logged in, then use HAU, log out, log in | The running session stays (not handled yet); the next login shows the first-time sheet and returns to the **same** account |
| 13 | Turn the network off, tap the button | An error message, no crash |
| 14 | Google login, warm and cold start | Unchanged |
| 15 | Web (`dev.denhau.ro`) and the Android app, if available | Apple page opens, returns signed in; "Cancel" returns to the login screen without an error |

Note the results in the Test log (section 5).
