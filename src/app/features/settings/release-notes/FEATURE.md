# Release notes (What's new)

Available from the desktop BuildInfo footer and the mobile Settings About card, using the lazy route `/main/settings/whats-new`. The archive is available in personal and business contexts. It has no database migration or mandatory modal.

## Archive contract

The bundled fallback is `src/assets/release-notes/index.json`, initially empty. Do not populate it with invented release history. The public JSON index uses schemaVersion 1 and a releases array, with one record per stable semantic version.

Each record contains schemaVersion: 1, version, revision (positive integer), status (candidate/published/withdrawn), published (web/android/ios), and entries. Each platform publication is null until verified or an object containing an ISO timestamp `at` with timezone; Android also requires a positive integer `build`, and iOS a string build number (one to three numeric components). Each entry has a unique id, category (feature/improvement/fix/security), nonempty platforms list, optional minimumClientVersion, and text.en/ro/ru with title and description. English is mandatory; the reader falls back to English if a translation is missing. Release tooling must provide all three translations.

Only published records with a nonfuture publication for the current client platform are displayed. Candidates, withdrawn releases and individual withdrawn platform publications never appear. The page labels releases newer/earlier than the actual installed version; on native, the build must also match for the current-release label. It does not claim that a newer release is installed. Minimum client versions are displayed explicitly. Text is rendered as plain text, never HTML.

## Remote delivery

No production URL is assumed. The injection token RELEASE_NOTES_ARCHIVE_URL defaults to null, so the bundled fallback is used without a network request. After the static archive endpoint has been verified, provide the full HTTPS URL at the app composition root (including the appropriate environment configuration). The endpoint must allow public credential-free GET from web and Capacitor origins, with CORS configured as needed. Do not place account identifiers, tokens or passwords in its URL. The reader sends no cookies or auth headers and refuses redirects. It validates the complete archive and falls back to the last validated in-memory archive or bundled fallback on malformed/unsupported responses or offline status; an update should only be promoted after the publication was independently verified.

## Validation

Unit tests cover stable version sorting, language fallback, platform publication and native build comparison, candidate/withdrawn filtering, malformed responses, credential-free requests and offline fallback. Screen tests verify the lazy route and localized plain-text rendering. Example data exists only in tests, not in the distributed index.

## Signed production delivery (disabled until controller commissioning)

The fixed allowlisted public URI is `https://app.denhau.ro/release-notes/index.json`. This is a proposed endpoint path, not evidence that it is already live. No real URL is enabled in the generated configuration by default. Every ordinary build, test and dev run regenerates disabled config. Only production web/native configuration uses the build-generated endpoint and signed prior archive.

The release controller must independently verify a public HTTPS GET returned the exact validated published archive bytes and the corresponding real platform publication. Never use a candidate, anticipated platform date or store draft. It then signs an exact receipt **for the FE build SHA/version**. This FE helper does not establish production verification itself and does not fetch or publish during builds.

In a protected release-controller build environment only, set all three:

- `HAU_RELEASE_NOTES_PROOF_DIR`: controlled directory containing exact UTF-8 `proof.json`, 64-byte raw Ed25519 `proof.sig` (signature over the entire proof.json bytes), and exact public `archive.json`.
- `HAU_RELEASE_NOTES_PUBLIC_KEY_FILE`: trusted release-controller Ed25519 public key PEM file (not the private key).
- `HAU_RELEASE_NOTES_PUBLIC_KEY_SHA256`: independently configured pinned SHA-256 of that public key's DER SPKI encoding. Do not source this fingerprint or key from the untrusted proof directory/PR/dispatch input. Maintain both in protected, reviewed build configuration.

Receipt has exactly the fields schemaVersion: 1, status: "verified-published-archive", endpoint: the fixed URL above, archiveSha256: exact lowercase SHA-256 of archive bytes, verifiedAt: actual recent UTC ISO timestamp when endpoint publication bytes were independently verified, sourceSha: exact full checked-out FE SHA, packageVersion: exact package version. Receipt must be <=24h old with no future publication records and at least one active verified published platform. Reverify/reissue if expired. For a first native release, the controller can sign the just-verified web archive before mobile build; do not enable a native build on an anticipatory promise. No private signing key is needed or accepted by FE CI.

`npm run generate-build-info` calls the delivery generator before the existing build-info script; all existing npm pre-build/start/test lifecycle hooks reuse it. With zero proof inputs it creates the ignored generated module with url/archive null and a disabled evidence sidecar. Partial/invalid input clears prior config and blocks the build. Successful verification embeds the exact public JSON for offline fallback and produces ignored `src/environments/release-notes-delivery.evidence.json` (source/receipt/archive/signer hashes). Controller must bind that sidecar to the private build attestation; do not expose it through the public archive. Normal CI tests receipt verification using only synthetic archives/ephemeral test keys. No real key, receipt, endpoint URL activation or GitHub secret/variable configuration is included here.

Remote requests are exact URL only, credential-free, no redirects, 5-second deadline, 2MB streamed byte limit, JSON content type, strict public schema (no candidates/private fields/future timestamps), and nonregressing archive revisions/history. Invalid/offline/oversized/stale requests retain the last verified in-memory or bundled fallback. No durable same-build offline note or invented release date is included. The release controller owns publication/withdrawal and must maintain incrementing revision and preserve history. Before commissioning, verify exact native CORS origins, CSP, HTTPS, endpoint status/content/digest and actual platform publication. This implementation deliberately makes no server change or live release.

Initial commissioning exception: a distinct signed status `verified-initial-empty-archive` may enable the fixed endpoint only when the independently observed HTTPS response is byte-identical to canonical JSON.stringify({ schemaVersion: 1, releases: [] }, null, 2) plus LF. The same signature, trusted key pin, source/version, digest and freshness checks apply. This receipt confirms connectivity and empty history, never actual publication. After verified platform availability, publish the independently signed actual archive revision as usual. No public release date is inferred.
