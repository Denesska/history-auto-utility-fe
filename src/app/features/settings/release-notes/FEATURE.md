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
