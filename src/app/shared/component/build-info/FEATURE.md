# Build info (`<app-build-info>`)

## Functionality

Shows which version of the app is running. In the desktop sidebar footer it is a compact line: on a release build `v0.5.2 · 10 dec. 2026`; on any other build (dev, test, or a production build that is not exactly a tagged release) an environment badge, `v0.5.2 +23` (hover "23 commits after v0.5.2"), `Build #456 · abc1234` (plus "modified" if built from uncommitted changes) and the build date and time. Both end with "You're up to date" or "Update available".

On phones (and as a section at the bottom of Settings) it is an "About the app" card with an environment badge at the top right (non-release only) and label/value rows: Version, Build (non-release; number, commit, "modified" tag), Since release (non-release, e.g. "+35 commits after v0.5.2", only when there are commits after the release), Built on (date; with time on non-release builds) and Status ("Up to date" / "Update available", hidden when unknown).

## Implementation

- `build-info.component.{ts,html,scss}`, standalone, input `variant: 'sidebar' | 'block'`.
- Reads `VersionService` (`core/version.service.ts`): `buildInfo` (`BuildInfo`, `core/build-info.model.ts`), `envName`, `isRelease` (prod, 0 commits since release, not dirty), `status()`. Build data is generated at build time into `src/environments/build-info.ts` by `scripts/generate-build-info.mjs` (`buildNumber` = git commit count, `commitsSinceRelease` = commits after the latest `vX.Y.Z` tag).
- Dates use `LocalDatePipe` (active Transloco language). i18n keys: `buildInfo.{title,env,labels,modified,commitsAfter}`; status reuses `sidebar.version.{upToDate,updateAvailable}`.
- Colors: `--sb-text-dim` / `--sb-accent` / `--sb-success` when rendered inside the sidebar (inherited custom properties), falling back to `--hau-*` tokens elsewhere; the `block` card (`.bic`) uses the Settings card tokens (`--hau-surface`, `--hau-border`, `--hau-radius-lg`) directly.
- Callers: `features/main` (sidebar, which also calls `versionService.check()`), `features/settings`.
