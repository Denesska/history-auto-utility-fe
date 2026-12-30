# HAU iOS — first App Store submission handoff

Documentation snapshot: 2026-12-30. Source reviewed at `develop` commit `78d70611d90907200b192d3d43982e8a4cf0ad2b` (0.6.7, including PR #76 privacy manifest). Read [IOS-HANDOFF.md](IOS-HANDOFF.md) for the existing build and device-test log. This checklist is for Vlad and the iOS agent; it is **not** approval to publish, change legal content, deploy, or change account settings. Recheck the latest source and Apple's current requirements on the day of submission.

## 1. App Store Connect: app information

Use the existing record if it has already been created. Do not create a second app or App ID.

| Field | Proposed value / instruction |
| --- | --- |
| Platform | iOS |
| Name | `HAU` (if Apple reports it unavailable, ask the owner before changing it) |
| Subtitle | `Car maintenance & documents` (27/30 characters) |
| Primary language | English (U.S.) (if already chosen, keep the existing setting) |
| Bundle ID | `ro.denhau.hau` — matches the Xcode target and Capacitor config. Select the registered explicit App ID; do not create another ID. |
| SKU | `ro.denhau.hau` if making the first record and no SKU exists; otherwise keep the existing immutable SKU. Internal identifier, not customer-facing. |
| Primary category | Productivity |
| Secondary category | Utilities |
| Support URL | `https://home.denhau.ro/#contact` — live HTTPS corporate contact form, support email and legal company address. |
| Privacy Policy URL | `https://app.denhau.ro/legal/privacy` — live public unauthenticated HAU policy, not the corporate website's separate policy. |
| Marketing URL (optional) | Leave blank unless the owner confirms the intended HAU marketing page. |
| User Privacy Choices URL (optional) | Leave blank until a suitable public data-management/deletion page is verified; do not substitute a generic login URL. In-app deletion must still work. |
| Copyright | `2026 Denhau Solutions SRL` (owner to confirm rights holder/current year at submission). |
| License agreement | Standard Apple EULA unless owner/legal counsel chooses a custom one; separately review HAU's own terms and age requirement. |
| Pricing / territories / trader declarations | Owner decisions; do not infer or alter. No new in-app purchases or subscriptions are implied by this handoff. |

Source: [App information fields](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/), [platform version fields](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/), [Apple categories](https://developer.apple.com/app-store/categories/). Public site checks: company contact route and HAU privacy route returned HTTP 200; HAU privacy English content is served at `https://app.denhau.ro/assets/legal/privacy.en.html`. The App Store privacy link should use the human-readable HAU route above, not the HTML asset. [Existing Google Play listing](https://play.google.com/store/apps/details?id=ro.denhau.hau) was publicly readable and is the feature baseline; it is not proof of any iOS build or of a specific currently installed Android build.

### English description (paste as plain text)

```text
Give every car a history worth keeping. HAU (History Auto Utility) brings your vehicle records, maintenance, documents and expenses together in one place, whether you own one car or manage several.

• Log maintenance, repairs, mileage and vehicle expenses.
• Plan upcoming work and keep track of document renewal dates, including Romanian RCA insurance, ITP inspections and road vignettes.
• Organize vehicle documents, receipts, photos and personal notes.
• Build a vehicle journal and keep the story behind each car.
• Record road trips, expenses and memories, with photos and locations on a map.
• Share vehicle access with the people you choose and manage selected shared trips.
• Generate vehicle sale contracts and review your spending over time.

HAU is designed for everyday drivers, car enthusiasts and anyone who wants to keep their vehicle information organized and easy to find.
```

Keywords (comma-separated, under 100 bytes):

```text
car,vehicle,service,repair,expenses,mileage,insurance,inspection,garage,trip,journal
```

Optional promotional text (under 170 characters):

```text
Your car's history, maintenance, documents and expenses in one place. Keep your vehicle records organized and never lose track of important renewal dates.
```

The description is below Apple's 4,000-character limit; do not add untested AI, push, Apple login, or other claims solely to attract downloads. For the first iOS release use the new-app metadata, not Android/Web release notes presented as iOS publication. Localize additional App Store languages separately when owner approves; English is sufficient for the primary draft.

## 2. Age Rating questionnaire

[Apple questionnaire definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) and [setting an age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/). Complete the questions based on the actual iOS build and its server capabilities, then Apple calculates the content rating; it is **not** the Google Play PEGI rating.

| Question / capability | Proposed response, verify against release build |
| --- | --- |
| Parental Controls | No — no such control verified. |
| Age Assurance | No unless an actual age verification/estimation or declared age mechanism is implemented; the terms alone are not verified age assurance. |
| Unrestricted Web Access | No if the app opens only fixed auth/legal/document links or the OS browser; verify no freely navigable in-app browser. |
| User-Generated Content | Verify. Apple asks about broad distribution: private journals, documents and invitation-only trip stories aren't a broad public feed. No only if that remains true for all accessible features. |
| Social Media | No if sharing remains invite/access-based with no public discovery feed/amplification; verify. |
| Messaging and Chat | No if no user-to-user chat/public posting; invitations alone are not chat. Verify. |
| Shared Location | Yes conservatively: shared trips can include real-world locations of expenses, memories and photos. Verify exact scopes; location shown solely to the same user is not sharing. |
| Advertising | No unless paid promotional advertising actually exists. |
| Profanity/horror/alcohol/tobacco/drugs/dating, medical/wellness, sexuality/nudity, all violence, gambling/contests/loot boxes | None/No where absent from the actual delivered app; do not guess if content capabilities change. |
| Made for Kids | No. |

**Important: actual HAU Terms require users creating accounts to be at least 18 years old** (`https://app.denhau.ro/legal/terms`, publicly served English content at `https://app.denhau.ro/assets/legal/terms.en.html`). After answering factual questionnaire questions, choose **Override to Higher Age Rating: 18+** to reflect that minimum age, rather than treating the calculated content rating as the legal eligibility age. Apple explicitly allows higher rating override for minimum age terms. If the owner/legal team changes the terms, reassess, not before. Do not mark the app for children.

## 3. App Privacy: proposed checkbox checklist (owner verification required)

This is a technical inventory and proposed form, not a certified legal declaration. Apple requires disclosure for the app and its third-party providers; evaluate the exact archived iOS build, production features/configuration and provider behavior. The [App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/) and [Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/) pages define the categories and purposes.

### First question

- **Does HAU or its third-party partners collect data? Yes.** Account, vehicle, documents, costs, trip and notification data are handled remotely.
- Proposed purposes below: **App Functionality** (AF), **Analytics** (AN) only for actual usage/performance measurement. Do not tick developer marketing, third-party advertising, personalization or other purposes without evidence and owner confirmation.
- Proposed linkage: **Linked to the user** (Yes) where HAU stores it under an account, vehicle, organization or device. For diagnostics/SDK data verify actual anonymization rather than assume it. Apple's linkage test covers device identifiers as well as named accounts.
- Proposed use for tracking: **No** only after owner verifies all active providers/SDK configurations do not perform cross-app/site targeted advertising, advertising measurement or data brokerage under Apple's definition. No evidence of advertising-based tracking was identified in source/available policy. Do not infer this from absence of IDFA alone.

### Select these based on reviewed functionality; verify final subcategory labels

| Apple data type | Proposed collected | Linked | Purpose / reason |
| --- | --- | --- | --- |
| Contact Info — Name | Yes | Yes | AF; account, contract parties, suppliers |
| Contact Info — Email Address | Yes | Yes | AF; auth, sharing, reminders/contact |
| Contact Info — Phone Number | Yes | Yes | AF; entered contact/contract/supplier data |
| Contact Info — Physical Address | Yes | Yes | AF; entered legal/contract/supplier information |
| Contacts | Yes | Yes | AF; directory/supplier records and shared collaboration contacts, not necessarily address-book permission |
| Financial Info — Other Financial Info | Yes | Yes | AF; vehicle prices/expenses, invoices, budgets and other financial records |
| Purchase History | Yes | Yes | AF; recorded vehicle/service/expense purchases and receipts |
| Location — Precise Location | Yes | Yes | AF; optional stored trip/map locations |
| Location — Coarse Location | Yes | Yes | AF; approximate location mode when used/stored |
| User Content — Photos or Videos | Yes | Yes | AF; vehicle and document images, receipts, trip/journal photos |
| User Content — Other User Content | Yes | Yes | AF; uploaded files, contracts, notes, journal and other user records |
| Search History | Yes | Yes | AF/AN where applicable; non-location searches and search logging/cache |
| Identifiers — User ID | Yes | Yes | AF; account, provider identifiers |
| Identifiers — Device ID | Yes | Yes | AF; device/push identifiers |
| Usage Data — Product Interaction | Yes | Yes | AF/AN where applicable; actual interaction telemetry |
| Usage Data — Other Usage Data | Yes | Yes | AF/AN where applicable; usage logs |
| Diagnostics — Performance Data | Yes | Verify linked (conservative Yes until confirmed) | AF/AN; app/service performance and diagnosis |
| Diagnostics — Other Diagnostic Data | Yes | Verify linked (conservative Yes until confirmed) | AF/AN; errors/logs |
| Other Data Types | Yes | Yes | AF; vehicle VIN/plate and identity/contract fields including national identity number where supplied |

### Verify before saving or publishing privacy answers

- [ ] **Financial Info — Payment Info:** check whether HAU ever receives payment instrument/IBAN/card details in invoice images, generated contracts or extracted fields, not just whether it processes payments. If collected, declare. External payments with no developer access are different. No established in-app payment system is assumed.
- [ ] **Diagnostics — Crash Data:** inspect actual archive privacy report, linked SDKs and production server/client reporting. No assumption of Crashlytics solely from Firebase package resolution.
- [ ] **Customer Support:** decide based on actual in-app support/contact submission and any retained support data. **Emails or Text Messages:** notification/reminder sending alone doesn't mean HAU collects the user's message content; check actual in-app messaging/support and any retained correspondence.
- [ ] **Sensitive Info:** determine whether collected material includes any Apple-defined sensitive information (racial/ethnic data, health, biometric, etc.), not simply because a national ID number exists. No current evidence of biometric identification; ID photo/OCR still contains personal information and must be treated carefully.
- [ ] Check active optional external providers (Gemini, Cloudflare and any configured alternatives), storage/maps/search, auth, notifications, actual usage telemetry. Confirm collection, retention, linkage, purposes, tracking, data transfers and opt-in behavior with owner/provider policy. Do not assume a provider is active because its code path exists.
- [ ] No evidence for Health/Fitness, Audio Data, Gameplay, Browsing History, Advertising Data, Body/Surroundings, credit info, or other unused categories; select only if actual behavior verifies collection. Test the final archive and current service configuration before submitting.
- [ ] Verify Apple's required-reason API and SDK declarations in the Xcode Organizer privacy report, and resolve any missing manifests or reasons (see next section). The app manifest does not replace App Store Connect privacy answers.

### Native privacy manifest and SDK checks

At the reviewed source, `ios/App/App/PrivacyInfo.xcprivacy` declares File Timestamp required-reason API access with reason `C617.1`; PR #76 adds the local manifest to the app target and a source check. This is not a comprehensive third-party or runtime data inventory. Firebase Messaging is present (13.3.0); a package resolution graph is not proof of linked Firebase Analytics/Crashlytics, nor proof that tracking is absent. On the Mac, archive final Release configuration, generate/inspect Xcode's aggregate privacy report, check which frameworks/packages are actually linked and their embedded manifests, verify reason codes and declared data types, and compare with the table above. No new reason should be selected unless justified by actual API use. See [Apple privacy manifest files](https://developer.apple.com/documentation/bundleresources/privacy_manifest_files), [required-reason API usage](https://developer.apple.com/documentation/bundleresources/describing-use-of-required-reason-api), [third-party SDK requirements](https://developer.apple.com/support/third-party-SDK-requirements/).

## 4. Privacy policy / AI consent blockers for first submission

**Do not publish this draft as legal text.** The current public policy (version 2026-12-18) and asset are reachable but do not yet describe Sign in with Apple. The existing policy and terms must reflect actual production functionality, including Apple auth and third-party AI before submission. Coordinate owner/backend/legal review and all supported languages (EN/RO/RU). Do not edit or deploy legal content from this handoff branch.

Suggested change list for the legal-content owner, based on actual code path; verify against deployed flows and provider terms:

- §2 authentication/profile: include Apple account-specific identifier, verified email (including Apple's private relay address if selected), and name only if supplied. Describe encrypted Apple refresh token storage for Apple token revocation during account deletion, not a claim that Apple passwords are stored. State actual retention and lawful basis.
- §3 source of data: include values supplied by the user and Apple on sign-in. §4 account data: use Google or Apple email as applicable, including optional relay. §5 recipients: document Apple authentication and revocation as appropriate and verify the actual provider/controller relationships, international transfer safeguards and retention terms.
- §9 deletion: describe initiating account deletion from HAU Settings; for Apple accounts, best-effort revoke the authorization with Apple, then clear the stored token and identifier as implemented; confirm observable production result and legal retention exceptions. Do not promise guaranteed external revocation if not verified.
- Optional receipt/document OCR (images/PDF), trip/journal selected text/photos: may be sent to Google Gemini, with Cloudflare fallback in relevant paths. Verify active provider and retention; current source includes a per-user extracted-result cache for seven days, expired records cleared on subsequent writes. Identity image OCR is processed in memory (Cloudflare default, possible Claude alternative depending on active configuration); no image/result caching in that specific flow; separately encrypted extracted fields may be saved by user choice. Confirm actual production configuration and each vendor's retention before promising it.

Draft addition for owner/legal review only (not ready to publish):

```text
If you choose Sign in with Apple, HAU receives an Apple account-specific identifier, a verified email address (which may be an Apple private relay address), and your name if you choose to provide it. HAU stores the information required to manage your account and, where applicable, an encrypted Apple refresh token so that authorization can be revoked when you delete your HAU account. We use this information for authentication and account management. You may initiate account deletion in Settings. For an Apple-linked account, HAU attempts to revoke the Apple authorization and removes the account's stored authorization information; any retention required by law is described in the existing deletion policy.
```

Apple [Guidelines 4.8 and 5.1](https://developer.apple.com/app-store/review/guidelines/) require an equivalent privacy-preserving login option for applicable third-party primary login, in-app account deletion, and clear disclosure and **explicit permission before sending personal data to third parties, including third-party AI**. A general privacy policy link or legal acceptance alone should not be assumed sufficient for the AI disclosure. Inspect exact iOS flow: tell user which data and provider are involved before transmission, get an explicit opt-in, provide a manual alternative/cancel path, and ensure declining does not silently trigger OCR/AI. Test every relevant optional AI path with fictitious samples only. If production policy/consent is incomplete, block submission and coordinate a separate fix; do not hide the functionality from reviewers.

## 5. Build and archive on Vlad's Mac

The public source/current package marketing version is 0.6.7; both Xcode App target configurations have `MARKETING_VERSION = 0.6.7`, `PRODUCT_BUNDLE_IDENTIFIER = ro.denhau.hau`, minimum iOS 15.0, and currently `CURRENT_PROJECT_VERSION = 1`. Apple accepted delivery of 0.6.7 build 1 (see section 9); a subsequent build has not been confirmed. A new archive must use a unique valid build number greater than 1 for the intended version; verify App Store Connect before choosing it. Do not change the release version without owner's direction. The review record/version must match the archived marketing version.

1. Work in a clean checkout of the exact **owner-approved release source** containing the manifest fix. This docs branch is handoff only, not a release approval. Compare final reviewed FE and public backend compatibility; don't silently build new develop changes into the first release. Record commit + tree + archive marketing/build number in the internal test log (no credentials).
2. Use a Mac/Xcode version meeting [Apple's current upload requirements](https://developer.apple.com/support/upcoming-requirements/), with appropriate signing access. Use SPM project `ios/App/App.xcodeproj`, not the obsolete workspace/CocoaPods path.
3. Obtain production iOS Firebase configuration through the authorized Firebase account. Place `GoogleService-Info.plist` only at the expected ignored project location (`ios/App/App/GoogleService-Info.plist`), matching `ro.denhau.hau`. Obtain approved browser-public build config via the established secure process; do not commit generated configuration, APNs `.p8`, Apple private keys, Firebase service-account JSON, provisioning archives or passwords. The APNs key configuration belongs in Firebase console, not in the app. Check Push Notifications and Sign in with Apple capabilities/provisioning in Release signing. See [Firebase setup](https://firebase.google.com/docs/ios/setup/) and [Apple-platform Cloud Messaging](https://firebase.google.com/docs/cloud-messaging/ios/get-started).
4. Release build uses the established App Store configuration, which excludes private relay configuration. From the approved checkout:

```bash
npm ci
npm run sync:ios:version
npm run build:ios:appstore
npx cap sync ios
open ios/App/App.xcodeproj
```

`build:ios:appstore` automatically runs the Firebase service-worker/build-info generation and marketing-version sync. Review `git status` afterwards; unexpected generated changes or placeholder configuration block archive. If the release notes proof/previous public archive integration is not configured in that build, obtain authorized signed delivery materials through the release owner; do not manufacture a proof or mark iOS as published. Native release notes availability is separate from Web publication. Keep the production service target and do not use a development/private-relay build for submission.

5. In Xcode choose App target, Release configuration and a generic physical iOS device destination. Check team/profiles, unique build number, bundle ID, icon, launch screen, required purpose strings and entitlements. Resolve packages, run tests, build, then Product > Archive. Inspect actual archive's version/build, entitlements, linked frameworks and privacy report; validate with Organizer. Record failures and stop, don't auto-upload a failed validation.
6. Test the exact Release/TestFlight build on a physical iPhone (not just Simulator, not just a previous dev build). After owner-approved upload use Organizer > Distribute App > App Store Connect > Upload. Choose normal App Store distribution, not TestFlight Internal Only, so the same build can later be submitted. Wait for processing, choose build in App Store Connect; use TestFlight for final smoke testing and keep a deliberate owner gate before review submission and public release. See [Xcode distribution](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases), [Upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/), [Choose a build](https://developer.apple.com/help/app-store-connect/manage-builds/choose-a-build-to-submit).

## 6. Physical device / TestFlight test checklist

Existing dev test log reports Apple native sign-in and push/tap tests on an iPhone XS on 2026-12-30, plus selected login/delete scenarios. They **do not** certify the final production archive, Apple account revocation result, or current TestFlight build. Current web/backend 0.6.7 is publicly deployed, but real native end-to-end production behavior remains to be verified. Treat old "prod not yet fixed" text in IOS-HANDOFF as historical and recheck live compatibility instead.

- [ ] Clean install, icon/splash, consent and initial screens; test all visible languages and dark/light layout on a physical iPhone.
- [ ] Google sign-in warm and cold, browser returns to HAU, session survives terminate/reopen, logout works. Reject invalid or cancelled callback cleanly.
- [ ] Sign in with Apple native button visible alongside Google (guideline 4.8); fresh Apple account, return user, Hide My Email relay, cancellation/offline, same email as existing Google account, no unintended merge or cross-account data. Test consent and persistent session. Verify actual production service supports it.
- [ ] In-app Settings account deletion with sacrificial fictitious account, including Apple authorization revocation verified by owner/backend through a private evidence channel; session invalidated, old data inaccessible, legally retained data handled correctly. Test no organization-owner deletion surprise and clear guidance if ownership transfer is required. Never delete the reviewer account as a smoke test.
- [ ] Create/edit fictional vehicle, maintenance, expense, document, date reminders; camera permission, photo library and PDF upload/open/share; denial/cancel cases; no real user's records or ID images.
- [ ] Optional AI OCR/contract and journal/trip AI: explicit disclosure/permission before vendor call, manual alternative, no transmission after cancel, use fabricated documents only. Test location permission allow/deny and location sharing scope; no background collection unless actually disclosed and enabled by owner.
- [ ] Trip sharing with dedicated fictional test accounts, car invitation accept/decline, shared journal story access only intended participants, no exposure to unrelated users. Test notification foreground/background/terminated; tapping routes to exact invitation, release APNs/FCM token works, opt-out works.
- [ ] Settings/About builds and release history if enabled: verify installed version and only confirmed platform release records. No iOS `published` status until independently verified public App Store availability.
- [ ] Verify no demo/placeholder endpoint, private relay, credential, real vehicle data or debugging UI in final archive. Test account reviewer flow and privacy report described below. Record exact device/OS/build/result; upload only after passing required checks and coordination.

## 7. App Review access and notes

Apple [App Review Guidelines 2.1](https://developer.apple.com/app-store/review/guidelines/) require functional review access and live services. HAU has significant account-based records requiring authentication. Since the app is not a guest-only demo, provide usable access to review all relevant functionality.

- Only use a dedicated existing Google reviewer account if the owner confirms it is available, isolated with **fictitious** data, accessible from a fresh device without owner-dependent approval, OTP, recovery challenge or personal account. Test the actual review sign-in path in a fresh production build before submission. If no such reliably accessible approved test account exists, block submission and ask owner for a compliant reviewer-access solution (do not create a hidden bypass or disable global security controls).
- Enter the dedicated review credentials only in App Store Connect's private App Review Information fields. No credentials, real account IDs, real personal documents, private device identifiers, verification codes or secrets in this repository, screenshots, issue, release notes or chat. Review contact details should be the authorized owner's/representative's current business contact details, provided privately by them.
- Populate a fictional vehicle, maintenance entry, document, expense, trip and journal story; use a fictitious disposable second account for sharing/deletion checks as appropriate. Don't include real VIN, national ID, contracts, personal photos or customer records. Keep reviewer dataset isolated and functional during review.
- Confirm production service and required optional functionality accessible to reviewer; if Apple sign-in has not passed E2E, the policy/AI privacy gap remains, or review access is unavailable, **do not submit**.

Proposed App Review Notes (paste only after checking each statement against the exact production archive and successful reviewer access; amend failures/known limitations honestly):

```text
HAU is a vehicle record and maintenance organizer. Its account is required to maintain and synchronize the user's vehicle documents, maintenance history, expenses, trips and journals. Sign-in options include Google and Sign in with Apple. The designated review account contains fictional sample records; its access information is provided in the private App Review Sign-In Information fields.

To test the core flow after signing in: open the garage, select or add a vehicle, add a maintenance/expense or document record, and open the Trips and Journal areas. Optional camera and location features are requested when used. Sharing invitations are restricted to the selected participants. Account deletion can be initiated from Settings; please use a separate disposable account to test deletion, rather than the provided reviewer account.

Some AI-assisted entry features are optional and have a manual alternative. The public privacy policy is https://app.denhau.ro/legal/privacy. Support is available through https://home.denhau.ro/#contact.
```

Do not use the notes to claim a feature tested if not actually checked. Never add a real personal account or a secret to notes. If an app feature requires specific external hardware or context, explain test path accurately in the private reviewer notes, rather than concealing it.

## 7a. App Store screenshots — capture on the Mac

The reviewed Xcode project explicitly sets `TARGETED_DEVICE_FAMILY = "1,2"` in both configurations: **iPhone and iPad**. Confirm this in the actual final archive; do not remove iPad support merely to skip screenshots. Apple's [current screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) are authoritative; follow the actual required slots in App Store Connect on the submission date (older instructions may still refer to 6.5/6.9-inch labels).

| Capture set | Accepted portrait pixel sizes | Plan |
| --- | --- | --- |
| iPhone Dynamic Island medium | 1179 × 2556 or 1206 × 2622 | Required by current Apple reference. Use iPhone 15/16/17/18 Pro or another listed compatible Simulator, and check actual pixel size. |
| iPhone Dynamic Island large | 1260 × 2736, 1290 × 2796 or 1320 × 2868 | Recommended additional set, particularly if the App Store Connect UI asks for large/6.9-inch. Modern Pro Max Simulator. |
| iPhone Face ID large (6.5-inch legacy) | 1242 × 2688 or 1284 × 2778 | Use only if required by the actual slot or as a supported alternative where Apple permits; modern large sets avoid unnecessary legacy captures. |
| iPad 13-inch | 2048 × 2732 or 2064 × 2752 | Required because HAU supports iPad. Use iPad Pro 13-inch M4/M5 or another supported Simulator. |

Landscape uses reversed width and height, but prefer a coherent portrait set where HAU's UI supports it. Apple requires at least one, up to 10 files per device size; supply **5–6 genuine screenshots** per required family if practical. PNG/JPEG accepted, no transparency/alpha channels. Apple may scale eligible large images for smaller display classes; do not manually distort UI just to fit a slot. If using a future iOS SDK, verify any new foldable/other display requirements on Apple's page (the reference currently lists a future iPhone Duo requirement starting April 2027 for applicable SDKs).

**Capture order (English primary localization):**

1. Garage/vehicle overview: show the core value and a fictional vehicle, not login/splash.
2. Maintenance and service history: visibly organized entries and mileage.
3. Documents and renewal reminders: fictional sample documents/expiry dates, no real identifiers.
4. Costs / expenses / reports: sample values illustrating expense history.
5. Trips and map: fictional route/places, expenses and memories; no home location or real user's coordinates.
6. Journal or controlled vehicle sharing: fictional story/invitation if verified in this archive.

Use the same fictitious demo dataset, language, light or dark theme, and coherent status bar style on device families. The first three should communicate the principal use cases clearly. For iPad capture actual iPad layout, not a stretched iPhone image. The [Apple screenshot review rule 2.3.3](https://developer.apple.com/help/app-review/guideline-reference/2-3-3-screenshots/) requires the set to show the actual app in use; avoid a title-art or login-only set. Optional labels/overlays must accurately describe what is on screen and leave the actual UI visible. The current [public Play listing](https://play.google.com/store/apps/details?id=ro.denhau.hau) showed three screenshot assets when inspected; these are Android marketing references only, not verified iOS captures. Reuse the wording/visual ideas if desired, but never upload Android status bars/device chrome, fabricated UI or misleading edits to the iOS listing.

**Mac capture procedure:** use the exact approved iOS source / matching build. In Xcode run the app on the specific iPhone and iPad Simulators (or physical devices of the required sizes). Use dedicated fictitious test data via the authorized test setup; the final visible screens must match the submitted app. Never put reviewer credentials or actual vehicle/user data into screenshots. For Simulator, navigate to each screen and use File > Save Screen (or native Simulator screenshot shortcut / `xcrun simctl io`); use the actual Simulator screenshot, not a desktop window capture. Example on Mac, replacing `<device-UDID>` with an actual device from list:

```bash
xcrun simctl list devices booted
mkdir -p AppStoreScreenshots/iphone AppStoreScreenshots/ipad
# If exactly one simulator is booted:
xcrun simctl io booted screenshot AppStoreScreenshots/iphone/01-garage.png
# If several simulators are booted, use the specific device instead:
# DEVICE_UDID='paste actual device UDID here'
# xcrun simctl io "$DEVICE_UDID" screenshot AppStoreScreenshots/iphone/01-garage.png
sips -g pixelWidth -g pixelHeight -g hasAlpha AppStoreScreenshots/iphone/01-garage.png
```

Repeat with clear filenames for each screen/device. If the PNG genuinely contains an alpha channel, export an opaque JPEG/PNG preserving the exact pixel dimensions and review it visually. Use the actual required device type and portrait/landscape slot, inspect readability at small product-page size, check that no real email, name, plate/VIN, contract, location or private identifiers are visible, and upload the images to the matching iPhone/iPad slots under **App Previews and Screenshots**. Optional app preview video is not required. Keep screenshots outside the code repo unless owner approves a dedicated sanitized assets branch; no store action without owner approval. See [upload screenshots](https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots/).

## 8. App Store Connect submission gate

1. On the iOS version page, add description, subtitle/keywords, correct categories, privacy URL, support URL, age answers, appropriate actual screenshots (required device sizes as displayed by Apple; iPad if the app supports it). Capture current iOS app from approved test data, not Android or mock personal data. See [Apple screenshot upload](https://developer.apple.com/help/app-store-connect/manage-app-information/upload-app-previews-and-screenshots/).
2. Verify App Privacy answers, live legal policy/AI consent, current 18+ terms override, rights of images/third-party content, trader/contact declarations, pricing/availability and encryption/export compliance. Owner must review encryption answers against actual archive/crypto use and Apple's export requirements; do not blindly answer No or declare exemptions solely from use of HTTPS. See [export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/). Confirm agreements are current; owner handles legal decisions.
3. Select processed exact version/build; fill private reviewer access and copy accurate review notes. Agree release mode with owner (recommend manual release after approval for first iOS launch so approval isn't mistaken for public availability). Confirm test checklist and no unresolved blocker.
4. Add for Review only after explicit owner instruction; this does not send review until selected submission is submitted. Send for review only after owner go-ahead. Review status, TestFlight, processed build and even Apple approval are **not public user availability**. See [Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).
5. After actual authorized publication, independently verify public App Store listing and exact installed iOS version/build with a real device; only then notify release owner to mark iOS publication for the localized release history. Keep Native platform receipt separate from Web/Android; no fabricated dates.

Stop and report blockers rather than bypassing signing, test, privacy, reviewer-access or approval gates. This file is deliberately documentation-only; legal text here is draft for owner review.

## 9. First delivery follow-up — 0.6.7 build 1 and export compliance

Status as reported by Denis on 2026-12-30: Apple accepted delivery of **HAU 0.6.7 (build 1)**. Apple also sent **ITMS-90683** for the missing `NSLocationAlwaysAndWhenInUseUsageDescription` purpose string. Delivery/processing is not review approval or distribution. Do not select or submit build 1 as the final release until these matters are resolved.

### Location-purpose correction and next build

[FE PR #77](https://github.com/Denesska/history-auto-utility-fe/pull/77) **merged to develop** at `2cf7820f4304d306350be8ab7cfa5045657ef6b8` on 2026-12-30; required hosted source check and GitGuardian both passed. The merged change adds the missing key with the existing accurate foreground-only purpose statement, and a regression check that the two location strings agree and no background location capability has been enabled. [FE PR #78](https://github.com/Denesska/history-auto-utility-fe/pull/78), the separate conditional export compliance change, subsequently merged to develop at `85e544db0ebeceabc14b3a6ff128395841b965fc`, also with both required checks green. Both plist keys are independently confirmed in that develop source. These source merges do not establish that a replacement archive has been built or uploaded; verify the owner-approved release commit first. A linked location SDK can trigger Apple's static check even without actual background access. Adding a plist explanation does not authorize or implement Always access. [Apple foreground purpose string](https://developer.apple.com/documentation/bundleresources/information-property-list/nslocationwheninuseusagedescription), [Always purpose string](https://developer.apple.com/documentation/bundleresources/information-property-list/nslocationalwaysandwheninuseusagedescription), [authorization choices](https://developer.apple.com/documentation/corelocation/requesting-authorization-to-use-location-services).

After owner approves the corrected exact release source, build the same marketing version **0.6.7** with a **new unique build number greater than 1** (e.g. 2 if still unused in App Store Connect; check existing uploads first). Do not change marketing version or reuse 1. In the actual archive's `Info.plist`, ensure both purpose strings are present, match the real foreground behavior, and `UIBackgroundModes` has no `location` entry. Test a fresh permission prompt (allow/deny), no background location request, and the intended foreground-only trip/map/Live behavior on a device. Verify Xcode archive signing and privacy manifest/readiness checks again. At this documentation update, a subsequent 0.6.7 build greater than 1 has **not** been confirmed. Wait until Apple processes the corrected upload and verify the warning is not repeated; no automatic upload/review/public-release action without owner's instruction.

### Export compliance questionnaire: verify the exact archive before answering

On 2026-12-30 the owner confirmed that the Mac archive inspection found no non-exempt encryption. This is the owner’s confirmation, not an independent inspection of the actual Mac archive by the documentation author. The subsequent merged PR #78 adds the actual Boolean `ITSAppUsesNonExemptEncryption = NO` in the develop source (verified `<false/>`). The source audit suggests HAU uses ordinary operating-system cryptography (HTTPS/networking through Apple APIs/WKWebView, Apple Keychain-based storage, etc.) and does not implement a proprietary encryption algorithm. Server-side AES/encryption in the backend is not itself an algorithm bundled in the iOS app. Firebase Messaging 13.3.0 has native Core/Installations dependencies; the full Swift Package Manager resolution graph can include gRPC/BoringSSL-related packages without proving that their cryptographic code was actually linked into the final app. A package list, a TLS URL, or a search in TypeScript alone cannot settle export classification.

- If the completed archive and linked third-party components confirm **encryption limited to Apple's provided OS cryptography**, Apple's questionnaire choice **None of the algorithms mentioned above** (the last checkbox in the screen with proprietary and independent standard algorithms) is the likely correct response. This does not mean HAU has no HTTPS or encryption.
- If it actually includes an implementation of industry-standard encryption **outside Apple OS**, such as linked BoringSSL/OpenSSL, or a bundled independent standard-algorithm implementation in a native or JS runtime, select the standard-algorithm choice (option 2 in that screen), not the last checkbox, and follow Apple's applicable documentation steps. Verify intended distribution territories including France; Apple may require a French declaration. If proprietary/non-standard cryptography is found, or both types are present, stop for owner/export-compliance specialist review and use the exact corresponding questionnaire option(s). Do not force a classification to clear a warning.
- The operating-system-only case normally needs no export documentation uploaded to Apple; that does not waive all legal export obligations. The current Boolean `ITSAppUsesNonExemptEncryption = NO` was merged following the owner’s archive confirmation. Confirm the value in the final replacement archive and reassess the exact linked native and JavaScript/WASM components whenever a material dependency or crypto-related change occurs; do not assume a past finding applies to a materially different archive. If documentation is required, use Apple's actual provided compliance code and applicable fields; do not invent one. Owner is responsible for final declaration.

Official Apple references: [Export compliance overview](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/), [Documentation by encryption type](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/), [Determine and upload app encryption documentation](https://developer.apple.com/help/app-store-connect/manage-app-information/determine-and-upload-app-encryption-documentation/), [Complying with encryption export regulations](https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations), [ITSAppUsesNonExemptEncryption](https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption).

### Mac archive evidence checklist (local/offline inspection, not a build or upload instruction)

Use the exact new Release archive that would be selected for review (Organizer > right-click the archive > Show in Finder). Replace the placeholder archive path locally. Do not paste raw binary dumps, link maps, configuration or paths to the public repository; share only the classification/evidence summary privately with the owner. Example read-only inspection on the Mac:

```bash
ARCHIVE='/absolute/path/to/the-reviewed-release.xcarchive'
APP="$ARCHIVE/Products/Applications/App.app" # confirm actual app bundle path in archive
INFO="$APP/Info.plist"
test -f "$INFO" || { echo 'Locate the actual app bundle first'; exit 1; }
EXEC=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleExecutable' "$INFO")
BIN="$APP/$EXEC"
plutil -lint "$INFO" "$APP/PrivacyInfo.xcprivacy"
/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$INFO"
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$INFO"
/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$INFO"
/usr/libexec/PlistBuddy -c 'Print :ITSAppUsesNonExemptEncryption' "$INFO" # expected false for approved OS-only archive
/usr/libexec/PlistBuddy -c 'Print :NSLocationWhenInUseUsageDescription' "$INFO"
/usr/libexec/PlistBuddy -c 'Print :NSLocationAlwaysAndWhenInUseUsageDescription' "$INFO"
/usr/libexec/PlistBuddy -c 'Print :UIBackgroundModes' "$INFO" # verify there is no location mode; missing is OK
xcrun otool -L "$BIN" # actual dynamic dependencies
xcrun nm -m "$BIN" | grep -Ei 'BoringSSL|OpenSSL|GRPC|SSL_CTX|EVP_|AES_(encrypt|decrypt)|ChaCha|sodium_|mbedtls|wolfSSL' || true
find "$APP" -type d -name '*.framework' -print
find "$APP" -type f \( -name '*.a' -o -name '*.dylib' -o -name '*.xcprivacy' -o -name '*.wasm' \) -print
```

The `nm` search is a **lead only** (false positives and stripped symbols are possible): undefined references to OS libraries are different from actual bundled algorithm definitions. In addition:

1. Inspect all embedded frameworks/extensions and each Mach-O executable found using `file` / `otool -L` / `nm -m`, not just the main binary. Check the actual Xcode Release target's linked framework/package products (Build Phases), and all object/static libraries included in the linker output. Xcode Build Settings > **Write Link Map File** (`LD_GENERATE_MAP_FILE = YES`) gives the link map for the **same exact archive build**, if enabled before that archive is made. Read its object-file and symbol sections locally; search for BoringSSL/OpenSSL/libcrypto, gRPC crypto transport, other standard/proprietary crypto or WASM implementations, and trace each match to the actual compiled and linked object. If a link map was not produced and stripped/static linkage cannot be determined, generate evidence on a separately owner-approved matching build, then reverify the final archive; do not infer absence from an empty `nm` result.
2. Compare package lock/resolution graph with the actual linked products (e.g. FirebaseMessaging/Core/Installations), archived payload and Xcode aggregate privacy report. A dependency resolved but not linked is not evidence that the final app exports that library. Conversely, statically linked code may not appear in `Frameworks` or `otool -L`; inspect link map and actual symbol/object origin.
3. Inspect the bundled Capacitor web runtime (`App.app/public` or actual generated web payload directory): production JavaScript chunks, WASM and included dependencies, not development tooling or the full Node package tree. Search filenames only first, then inspect matching code locally, distinguishing WebCrypto/browser OS APIs (`crypto.subtle`, `getRandomValues`) from an independent JS/WASM algorithm implementation. For example:

```bash
# Run only if the actual archived web directory exists.
WEB="$APP/public"
grep -RilE 'crypto-js|tweetnacl|libsodium|boringssl|openssl|aes.encrypt|aes.decrypt|chacha20|crypto\.subtle|WebAssembly' "$WEB" || true
```

No single grep is definitive; minified code can hide names, and hashing/identifiers alone are not necessarily encryption. Cross-check final emitted chunks, real production imports/dependency provenance, any WebAssembly and third-party docs, then record exactly what implements cryptography and whether it is provided by Apple OS. Confirm no excluded private relay or independently bundled crypto in the final build.

4. Record version/build, exact reviewed source commit/tree, archive inspection date, linked crypto library findings (including whether any independent standard algorithms are truly compiled in), and the reason for the proposed questionnaire choice. If uncertain, do not mark the last checkbox; ask the owner for a verified export classification. Keep this evidence private. No actual App Store form submission, plist export-compliance change, release or source merge is authorized by this document.
