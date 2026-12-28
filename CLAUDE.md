# HAU Frontend — Conventions

Frontend-specific rules for `history-auto-utility-fe`. These apply on top of the
root `/var/www/hau_app/CLAUDE.md` (env safety, i18n, git workflow). This file
will keep growing — next up: app structure and a map of which shared component
to use for which UI pattern.

---

## iOS work: read `ios/IOS-HANDOFF.md` first

Before building, testing or changing anything for iOS (`ios/`, Capacitor iOS
plugins, native login/deep links), read `ios/IOS-HANDOFF.md`: what was done,
how to build (Xcode only, SPM — no CocoaPods), the test checklist and open
issues. **After every iOS test session, add an entry to its "Test log" and any
backend/server needs to "Requests for the server side", then push to
`develop`** — the server-side session reads that file to pick up results.

---

## Feature boundaries

**Every feature under `src/app/features/<name>/` has exactly one public entry
point: `index.ts`.** Other features and the shell import a feature only
through `@hau/features/<name>` — never via a deep
`@hau/features/<name>/**` path. This is what makes `docs/architecture-audit.md`'s
"boundaries eslint plugin" item not a trap: the barrel is the contract, the
lint rule just catches accidental drift from it.

- **What a feature's `index.ts` exports**: whatever other features/the shell
  actually consume today — typically route-constant objects (`CARS_ROUTES`,
  not the route array), facades/NGXS state classes the shell provides at the
  composition root, public services (`SupplierApiService`,
  `OrganizationApiService`), model/DTO types, guards, and the handful of
  components embedded directly in another feature's template
  (`NotificationsPanelComponent`, `AccountDetailsComponent`). A feature with
  nothing to export yet still gets an `index.ts` (`export {};`) so the
  boundary exists before the first consumer shows up.
- **Never exported from `index.ts`**: route arrays (`*.routes.ts`) and
  lazy-loaded pages. The shell (`features/main/main.routes.ts`) and
  `app.routes.ts` load those with a dynamic `import('../cars/cars.routes')`
  by relative path, which is the one sanctioned exception to "go through the
  barrel" — a barrel re-exporting a route array or a lazy page would pull it
  into whatever imports the barrel eagerly, or create a cycle.
- **Inside a feature, never import your own `index.ts`.** Use a relative
  path or your own deep `@hau/features/<name>/...` alias instead — importing
  your own barrel is how `A/index -> B/index -> A` cycles happen.
- **The composition root** (`app.component.ts`, `app.routes.ts`, `main.ts`)
  follows the same rule as any other consumer: it may depend on any feature,
  but only through that feature's barrel.
- **`core/` and `shared/` still must never import `features/*`** at all, not
  even via a barrel — unchanged, still `"error"` in `.eslintrc.json`.
- **The lint rule**: `eslint.config.js` discovers every folder under
  `src/app/features/` and generates a `no-restricted-imports` block per
  feature (plus one for the composition root), banning deep imports into
  every *other* feature and the feature's own bare barrel import, with a
  message pointing back here. Severity is `"warn"` — it should guide, not
  block a build, while existing code still finishes migrating onto it.
- **Known, tracked exception**: `cars-details.component.ts` depends on
  `maintenance`/`documents` for a couple of services and route paths — a
  real architectural coupling (cars shouldn't know about maintenance),
  routed through their barrels for now with a `// TODO(3d)` comment, to be
  resolved in a later refactor step rather than papered over with an
  eslint-disable.
- **Car page contributions**: a feature that owns a tab/action on the car hub
  (its tile grid, the desktop sidebar's per-car subnav, the "…" sheet's "add"
  actions) exports a `provideXCarPage()` from its `index.ts` instead of the
  shell hardcoding that tab — see `core/car-page/FEATURE.md` for the
  `CarTabContribution`/`CarActionContribution` contracts and where each
  feature's own car-tab routes file is mounted.
- **Nav destinations (mobile bottom bar)**: a feature that offers a bottom-bar
  destination exports a `provideXNav()` from its `index.ts` (often a sibling of
  `provideXCarPage()`) instead of the shell hardcoding it — see
  `core/navigation/BOTTOM-BAR.md`, the reference for the bottom bar (contract,
  takeover, and the checklist for adding a feature to it).

---

## Page actions live in the top bar

**Every action that acts on the whole screen is an icon-only round button in
that screen's top bar — not just close/save/edit/delete. Any page-level
action (open a related report, delete the record you're viewing, invite
someone, leave/remove something) belongs there too, never as a labeled
button sitting in the page body. One glyph, no visible text, round, same
`.hau-header-icon-btn` class as everything else up there.**

This generalizes the close/save/edit/delete table below — those four are the
most common cases, not the whole rule. Before adding any button that acts on
the page as a whole (rather than one row in a list), ask "could this be a
round icon in the top bar?" first. If yes, it goes there. Example of the
rule being broken: the Organization screen's "Costuri flotă" / "Șterge
organizația" / invite / create / leave buttons (built 2026-10-01) are
inline, icon+text buttons living in the page body — they should have been
top-bar icon buttons from the start, and are due a pass to bring them into
line rather than used as a precedent for new screens.

The top bar is the shared shell header (`features/main/main.component.html`, fed
by `core/header-actions.service.ts`) for a routed page, or
`<app-fullscreen-panel>`'s navbar (`fspStart`/`fspEnd`) for a full-screen
takeover panel. Both use the same button class, `.hau-header-icon-btn` — see
below. Never put a page-level action in a labeled bar at the bottom of its
content, and never duplicate a top-bar action down there.

### Which action goes where

| Screen state | Start slot (left) | End slot (right) |
|---|---|---|
| **View** (read-only detail) | back (the shell's own) | edit, delete |
| **Edit / Create** (a form) | **close** | **save** |

- A form shows **no back and no delete**. Its close button *replaces* the shell's
  back button rather than sitting next to it — leaving a half-filled form is the
  same intent as cancelling it, so two buttons for it is one too many. Delete
  belongs to the view you edit *from*, not to the form.
- A read-only view shows **no save**, and keeps the normal back button.
- Icons are fixed app-wide: `close-outline` (close/cancel), `checkmark-outline`
  (save, with `--primary`), `create-outline` (edit), `trash-outline` (delete,
  with `--delete`). Don't reach for `save-outline`, `pencil-outline` or an
  `ellipsis-horizontal-outline` "more" menu for these four — they were each in
  use on some page before this was unified, and picking a different glyph for
  the same action is exactly what made every page feel like its own app.
- While a save is in flight, swap the checkmark for an `<ion-spinner>` inside
  the same button (class `.header-btn-spinner`) rather than adding a separate
  progress element.

### What may still live at the bottom

Only **special** actions — ones with no equivalent in the close/save/edit/delete
set, and that genuinely can't be a top-bar icon (a multi-word choice like "save
as draft" vs. "save", or a wizard step). Current legitimate examples: "save as
draft" (Jurnal), "save & add another" (Adaugă vehicul), the mobile wizards'
back/skip/next, "remove from garage", "download file". Also fine, and *not*
page actions at all: buttons that act on a single row of a list (a note card's
copy/delete, a list item's context menu, an interval row's inline save/cancel)
— those stay on their row. This is a short, closed list, not a catch-all for
"didn't fit the four verbs" — see the rule above.

### "Add" on a list screen is a separate rule — and it's a FAB on mobile

The four actions above are for a screen showing/editing **one record**. A
**list** screen's "add" follows its own app-wide split, at **1024px**:

- **≥1024px** — a `+` in the top bar's end slot (`.hau-header-icon-btn--primary`).
- **<1024px** — a **bottom-right** `ion-fab` (`slot="fixed" vertical="bottom"
  horizontal="end"`), local to the page.

Both are declared in the page's own template and swapped **purely by CSS** — a
`display: none` / `@media (min-width: 1024px) { display: block }` pair on a
wrapper around the header button, and `@media (min-width: 1024px) { display:
none }` on the `ion-fab`. No JS viewport detection, no `@if` on a breakpoint.
See `documents-list`, `maintenance` (Istoric), `car-documents` and `blog-list`
— all four use the identical pattern; copy one of them.

**Don't confuse this with the shell FAB.** `MainComponent`'s `.hau-fab` is
**centre**-bottom, notched into the bottom tab bar, and is driven by
`FabActionService` (a nav takeover, e.g. a trip in progress, can override it —
`core/navigation/BOTTOM-BAR.md`). It only exists while the tab bar does (`!hideBottomNav`),
so on any car-scoped or form route it's gone — which is exactly why those
screens need their own bottom-right `ion-fab`. A page-local FAB must therefore
not render while the shell FAB does, or the user sees two "add" buttons.
**Mechanism (2026-10-23):** every page-local `ion-fab` is wrapped in
`@if (!device.pageFabHidden()) { ... }` (`readonly device = inject(DeviceContextService)`).
`pageFabHidden` is true when the tab bar is rendered (<1024px) AND the page
registered a `FabActionService` action. During a nav takeover (e.g. an ongoing
trip) the shell "+" offers both actions in a choice sheet, so there is still
only one "+". Register the shell action on every page that has a FAB (same action as the FAB); a page that doesn't register one keeps
its FAB. Routes without the bar (car-scoped, forms) keep it too. The `@if (isScoped)`
guard in `blog-list` is now redundant but harmless.

**Both `.hau-fab` and `.hau-bottom-tabs` are `display: none` at ≥1024px** —
desktop navigates from the sidebar. So a page that relies on the shell FAB for
its "add" still needs the header `+` on desktop, or that screen has *no* way to
add anything. Check both widths whenever you wire up an "add".

**A list screen missing either half is a bug, not a style choice.** The Jurnal
was missing one at each end until 2026-09-09: the car-scoped view had only the
header `+` at every width (so no FAB on a phone — it stood out immediately
against every other list screen), and the unscoped view had only the shell FAB
(so nothing at all on desktop once its list was non-empty).

**Deliberate exception: the trip detail screen (Călătorii, 2026-12-13, user decision).** On phones the shell top bar's end slot is taken by the full-width Expenses | Diary tabs (`HeaderActionsService.set(tpl, { stretch: true })`), so the trip's page-level actions (Finish/Reopen trip, edit, delete) stay as a compact row under the title instead of top-bar icons. Don't move them into the bar on phones and don't use this as a precedent for other screens.

**Deliberate exception: the Organization screen (2026-10-01).** It has no
header `+` and no FAB for "add organization" — that action lives entirely as
a "+" chip, always first, inside the org switcher row (`organization.
component.html`'s `.org-switcher`). Organizations are themselves rendered as
chips the user switches between, so "add one" reads naturally as another chip
in that same always-visible row rather than a separate floating affordance
elsewhere on the screen. Don't treat this as a precedent for a different list
screen — it only makes sense here because the switcher row already exists and
is always on screen; a screen without an equivalent always-visible row still
needs the normal FAB/header-`+` split above.

### How a page projects its buttons

`HeaderActionsService` holds three signals: `title`, `template` (end slot) and
`startTemplate` (start slot; while it's set, the shell renders it *instead of*
the back button). Declare `<ng-template #headerActionsTpl>` /
`#headerStartActionsTpl` in the page's own template and register them with
`set()` / `setStart()`.

- **A routed page** registers in `ionViewWillEnter` and calls `clear()` +
  `clearTitle()` in `ionViewWillLeave` — *not* `ngOnInit`/`ngOnDestroy`
  (`IonicRouteStrategy` caches routed components, so `ngOnDestroy` doesn't
  reliably fire). Examples: `documents-form`, `blog-entry-write`,
  `document-detail`, `maintenance-record-detail`, `blog-entry-view`.
- **A non-routed child component** that owns the form (`cars-form` inside
  `cars-create`/`cars-edit`, `car-notes-panel` inside `car-notes-page`) exposes
  its `TemplateRef`s publicly and registers them in its own `ngAfterViewInit`;
  the routed parent re-registers them on each `ionViewWillEnter` (for cached
  second visits) and clears them on leave.
- **When the same screen switches between states** (car Notițe: list → add/edit
  form), keep one end-slot template that branches internally, and set/clear the
  *start* template as the form opens/closes — a start template that renders
  nothing still hides the back button.

### `.hau-header-icon-btn` is the only top-bar button

Defined once, globally, in `theme/hau-design-system.scss`: a 38px bare circular
icon button — no fill, no border, no shadow — with `--primary` and `--delete`
color modifiers. Contrast comes from the header's own blurred scrim, not from
per-button chrome.

**It has to be global, and the bare look has to be its default.** These buttons
are declared in each page's template and rendered somewhere else (through
`ngTemplateOutlet` in the shell header, or `<ng-content>` in
`<app-fullscreen-panel>`), so Angular's view encapsulation ties them to the
*declaring* component — neither `main.component.scss` nor
`fullscreen-panel.component.scss` can reach them with a scoped selector, and
attempting it silently does nothing. This was learned the hard way: the same
three-line "strip it back to bare" override ended up copy-pasted into ten
component stylesheets, was missing from an eleventh (`blog-list`, which
therefore showed a bordered circle where every other header showed a bare
icon), and a `color: #fff` rule for the car-hub photo overlay in
`main.component.scss` never applied at all. Fixed on 2026-09-09 by folding all
of it into the global class. **Don't reintroduce a per-page copy** — if a page
needs a genuinely different state (e.g. Garaj's view-toggle "selected" fill),
give it its own class alongside and let specificity win, like
`.toggle-btn.active` in `cars-list.component.scss`.

---

## Safe-area / status bar rule (native mobile)

**Any UI element positioned at or near the edge of the screen — a header, a sticky
navbar, a floating button, a full-screen takeover panel — must account for the
device's safe-area insets. Never assume a fixed pixel value is enough clearance
from the top or bottom of the viewport.**

This app runs as a native Capacitor app (Android/iOS, see `capacitor.config.ts` →
`SystemBars: { insetsHandling: 'css' }`) with an edge-to-edge WebView: the page
draws *underneath* the OS status bar and (on some devices) the bottom gesture
bar. CSS is the only thing standing between your UI and the phone's own clock/
battery/signal icons.

### Where the values come from

`src/global.scss` bridges Capacitor's injected `--safe-area-inset-*` (and the
web `env(safe-area-inset-*)` fallback) into Ionic's own variables:

```scss
html {
  --ion-safe-area-top:    var(--safe-area-inset-top,    env(safe-area-inset-top,    0px));
  --ion-safe-area-bottom: var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px));
  --ion-safe-area-left:   var(--safe-area-inset-left,   env(safe-area-inset-left,   0px));
  --ion-safe-area-right:  var(--safe-area-inset-right,  env(safe-area-inset-right,  0px));
}
```

Always consume `var(--ion-safe-area-top, 0px)` / `var(--ion-safe-area-bottom, 0px)`
(never the raw `env()` unless you're outside Ionic's scope entirely) — and
always keep the `, 0px` fallback so it's harmless on web/PWA, where the inset is
usually `0` anyway.

### The pattern to use

- **Top-edge content**: `padding-top: calc(<your base padding> + var(--ion-safe-area-top, 0px));`
- **Bottom-edge content** (2026-10-23): use `--hau-safe-bottom` (full-viewport things),
  `--hau-page-safe-bottom` (sticky rows / `ion-fab` inside a routed page) or
  `--hau-bottom-offset` (viewport-fixed things that must also clear the tab bar),
  published by `src/app/core/device/device-context.service.ts` — not raw
  `--ion-safe-area-bottom` / `env()`. UI is lifted only when Android uses 3/2-button
  navigation (detected natively by `MainActivity`); with gesture nav it sits at the
  bottom. See `core/device/FEATURE.md`.

Bottom-edge handling has been correct in this app from early on (see
`.hau-bottom-tabs` and `.mobile-notif-sheet` in `main.component.scss`, or
`remove-car-panel.component.scss`) — always add the *full* inset, no arbitrary
multiplier. Top-edge handling was the one that broke (see incident below) —
mirror the same full-value pattern there too.

### Where this already lives (don't re-derive it, extend it)

- **Every normal routed page** (Garage, Documents, Reports, Settings, Maintenance,
  Plan, Notes, Sharing, Journal, Blog, and per-car sub-pages) goes through the
  shared shell in `features/main/main.component.html`/`.scss`. Its floating
  header (`.hau-header--minimal`) and the content's top clearance
  (`.main-outlet--floating-header { --padding-top: ... }`) already fold in
  `var(--ion-safe-area-top)`. If you touch that file, don't strip the safe-area
  term back out.
- **Full-screen takeover panels** (a panel that covers the whole viewport above
  the routed shell, `position: fixed; inset: 0`, not a routed page and not a
  bottom sheet) — use `shared/component/fullscreen-panel/` (`<app-fullscreen-panel>`).
  It owns the fixed/inset host positioning *and* the safe-area-aware sticky
  navbar padding, with `[title]` + `fspStart`/`fspEnd` projected-content slots
  for the navbar actions. **Do not hand-roll a new `position: fixed; inset: 0`
  panel with its own navbar** — that's exactly how this bug happened twice
  independently (see incident below). Extend `<app-fullscreen-panel>` if it's
  missing something (e.g. a new slot), don't fork it.
- **Bottom sheets** (anchored with `bottom: 0`, don't reach the top of the
  screen — e.g. `remove-car-panel`, the nested "Piesă nouă" sheet in
  `add-maintenance-panel`) don't need top safe-area handling, only bottom.
- **The shared header/back button** (`MainComponent`, `.hau-header--minimal`
  in `main.component.scss`) sits in normal document flow on every route except
  the car hub root, and reserves real space automatically — a routed page never
  needs its own top-clearance CSS to avoid the back button, on any device, for
  any button size. Don't reintroduce per-page compensation (`--padding-top`
  overrides, hand-tuned margins) to work around it; if a page's content feels
  misaligned under the header, fix the header, not the page. See the
  2026-09-03 incident below for why this is a hard rule now, not a preference.
- **The back button is icon-only, everywhere, on purpose** — a plain round
  outlined arrow (`ion-back-button` with `text=""`, `border-radius: 50%`), no
  destination label, no per-page/per-route wording. It used to render a text
  pill (car name, "Istoric", "Garaj", ...) computed from the current route —
  that logic (`scopedCarName`, `backSegmentLabelKey`, `SEGMENT_LABEL_KEYS`) was
  removed on 2026-09-03 because with the header already uniform, "where does
  back go" is obvious from context and doesn't need spelling out. Don't add a
  `[text]` binding back to `ion-back-button` for a new scoped route — keep it
  icon-only.
- **Native vs. web is decided in exactly one place**: `--ion-safe-area-*`
  default to `0px` in `global.scss` and only resolve to the real inset under
  `body.hau-native` (set once, in `app.component.ts`, when
  `Capacitor.isNativePlatform()`). Every consumer (`var(--ion-safe-area-top,
  0px)`, `var(--ion-safe-area-bottom, 0px)`, ...) is automatically correct on
  both without knowing which platform it's on — don't add a `Capacitor.
  isNativePlatform()` check next to a safe-area usage; that check already
  happened upstream.

### Incident (2026-09-03): back-button pill overlapping page content, and safe-area padding wasted on web

Two related bugs, same root cause — the shared header was fighting its own
layout instead of using it:

1. `MainComponent`'s shared header rendered the back button as a floating,
   frosted-glass pill, **absolutely positioned** over the page (deliberately,
   so the app "feels like it has no header at all"). The content clearance
   reserved above it was a *guessed* `16px`, not a measurement — the pill
   itself renders at roughly 34px tall. On `cars-form` (Adaugă/Editează
   vehicul) and `document-detail`, whose own breadcrumb sits close under the
   header, the pill visibly overlapped the breadcrumb text. Same class of bug
   as the 2026-08-15 incident below, smaller scale — another hand-tuned pixel
   constant that turned out to be wrong.
2. Separately: `index.html` sets `viewport-fit=cover` (required so the native
   WebView can draw edge-to-edge at all) — but that same meta tag makes mobile
   Safari/Chrome report a non-zero `env(safe-area-inset-top)` in a *plain
   browser tab* too, on notched phones. The browser's own address bar already
   pushes page content below the notch there, so on web that inset was pure
   dead space stacked on top of the browser's own chrome, for no reason.

Fix, for both: stop compensating per-page and stop guessing. `.main-page`
(the `ion-page` wrapping `ion-header` + `.main-outlet`) was already a flex
column — the header now stays in *normal* document flow instead of
`position: absolute`, so the browser reserves exactly the space it actually
needs, for every route, automatically; no page anywhere needs its own
top-clearance CSS again (`document-detail` used to fight the old mechanism
with `--padding-top: 0 !important`, which is gone now — nothing to fight).
The one deliberate exception is the car hub root (`.hau-header--overlay`),
whose hero photo is meant to bleed under the header on purpose — that route
keeps the absolute/overlay behavior. And `--ion-safe-area-*` now default to
`0px` and only pick up the real inset under `body.hau-native` (see the bullet
above) — correct on web and native without either place asking "am I native?"
itself.

### Incident (2026-08-15): status bar overlap shipped in the Garaj redesign

The "Redesign Garaj navigation shell" commit (`036beb2`, 2026-08-14) replaced
the old per-page headers with a shared floating header + a hardcoded
`--padding-top: 48px` on page content. That fixed value didn't include
`var(--ion-safe-area-top)`, so on edge-to-edge Android the "My Garage" title
(and every other page's title) rendered under the phone's status bar. The Car
Details hero photo intentionally bleeds to the true top edge of the screen for
a visual effect — its fullscreen/expand button (`photo-carousel.component.scss`
`.pc-expand`) sat at a flat `top: 8px` with no inset awareness, landing right on
top of the battery/signal icons. Two more panels
(`add-maintenance-panel`, `reports-records-panel`) turned out to have
independently hand-rolled the exact same `position: fixed; inset: 0` + sticky
navbar pattern, each with its own copy of the safe-area fix (or lack of it) —
which is why that pattern was extracted into `<app-fullscreen-panel>` rather
than patched three separate times.

**Rule going forward:** before adding any new header, sticky bar, floating
button, or full-screen panel, ask "what happens on a device where the status
bar overlaps this pixel?" — and either reuse `<app-fullscreen-panel>` /
`main.component`'s existing floating-header mechanism, or add the
`var(--ion-safe-area-top|bottom, 0px)` term yourself, full value, no shortcuts.
