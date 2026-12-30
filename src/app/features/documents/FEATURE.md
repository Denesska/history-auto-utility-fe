# Documents (Documente)

## Functionality

Documents is where every legal/administrative document for a car lives —
insurance, technical inspection, road tax, registration — so you can see at a
glance what's valid, what's about to expire, and what has already lapsed. It
also keeps any other file you want to hold on to, with or without a car.

### Document types

Seven types are recognised, each with its own icon and color:

- **RCA** — mandatory car insurance
- **CASCO** — optional comprehensive (own-damage) insurance: theft, collision,
  own-vehicle damage, on top of what RCA covers
- **ITP** — periodic technical inspection
- **ROV** — road vignette: the Romanian *rovinietă*, or a vignette for another
  country (see below)
- **Talon / Registration** — the vehicle registration certificate
- **Road tax**
- **Other document** — anything else you want to keep: an authorisation, a
  fine, your own calculations (see below)

Each type shows only the extra fields that make sense for it. RCA has the most
(insurer, policy series, policy number, bonus-malus class, premium + currency,
policyholder name, personal ID). CASCO takes the same policy fields as RCA
(insurer, policy series/number, premium + currency, policyholder, personal ID)
but has no bonus-malus class, since that's an RCA-only concept. The remaining
types just take an optional provider/premium. Vehicle, issue date, expiry date
and the attached file are common to all types. Like RCA, a CASCO policy
defaults to a 1-year validity period from its start date.

In a business account, whenever the free-text provider/insurer field shows, an optional **supplier**
dropdown appears next to it — pick an entry from your supplier directory (see
the Supplier feature) instead of just typing the name, so the document shows
up if you ever look up "everything from this broker." Leaving it unset is
fine; the free-text field works exactly as before. Personal accounts have no
suppliers, so they never see the dropdown or a supplier name on the detail page.

### Adding or editing a document

- Attach the file with the full-width camera + gallery button (take a photo or pick a file, PDF included); on a computer it is a single "choose file" action. Drag & drop is not supported; a small line below states the accepted formats.
- Pick the type and the vehicle (when adding from the global Documents page the vehicle starts on the car the list is filtered to, else the car of the trip in progress, else your favorite car, else the first one, and you can change it; cars shared with you as read-only viewer are not offered; a scanned file can still switch it to the car it recognises while you haven't picked one yourself), then fill in the dates. Issue and expiry dates
  are pre-filled with a sensible default period for the type you chose, so the
  common case needs no typing.
- The price has a **currency** picker next to it: RON, EUR, USD
  or MDL. A new document starts in the currency of the country the device is in
  (detected from the device time zone, then language; RON if unknown), see the
  default-currency feature. A price in any currency other than RON is **converted to RON
  automatically** at the official BNR exchange rate **on the day it was paid**
  (the "Valid from" date). For a weekend or holiday that's the last rate BNR
  published before it. The form says so under the price. The document keeps the original amount, the RON
  equivalent, the rate used and the date of that rate, and its detail page shows
  e.g. "≈ 527.18 RON · BNR rate: 1 EUR = 5.2718 RON (25 Sep 2026)". Editing a
  document later only re-converts it if you change the price, the currency or
  the "Valid from" date. If BNR can't be
  reached, the document is still saved, just without the RON equivalent.
- Required fields (type, vehicle, issue date, and expiry date unless "no expiry") carry
  a red asterisk. Pressing Save with any of them empty turns them red with a message
  underneath, scrolls to the first one and puts the cursor in it; nothing is saved.
- ITP has a **2-year** switch (the usual choice for a newer car), which moves
  the expiry date accordingly.
- A document that genuinely never expires can be marked **no expiry**, which
  drops the expiry-date requirement.
- You can attach the document's **file** — a PDF or a photo — by picking it or
  dragging it in. One file per document; attaching a new one replaces the
  reference to the old one. When editing a document that already has a file, its
  name is shown along with a **view** link that opens it.
- If the document saves but its file can't be uploaded, you're told so
  explicitly — the document is kept, and you can re-attach the file by editing
  it.
- **Attaching a PDF or a photo when adding a document reads it automatically**
  and fills in what it finds: type, insurer, policy series and number,
  policyholder and personal ID, premium and currency, bonus-malus class (RCA
  only), and the validity dates (the start date also serves as the issue
  date, since the form has a single "issue / valid from" field). If a text PDF
  is in a layout the free reader can't fully understand (missing policy number
  or dates), it is automatically re-read by the AI and the results are merged.
  A banner tells you what was recognised, warns
  about anything it wasn't sure of, and says so plainly if the reading failed
  or the service is temporarily unavailable — you can always correct or
  complete any field by hand. This only runs when adding, never when editing
  an existing document.
- If the period you entered **overlaps an existing document of the same type**
  for that car, you're told which one(s) it clashes with and asked whether to
  continue. If you do, you then choose which of them should count as the
  *active* one; the others are automatically marked inactive rather than
  deleted, so the history stays intact.
- The form's two actions — **close** and **save** — sit in the top bar as round
  icon buttons, and nothing is duplicated at the bottom of the form. The save
  button turns into a spinner while the document is being saved and its file
  uploaded.
- **Unsaved changes:** closing the form (close button, breadcrumb, device/browser
  Back, or leaving the page) after entering or changing anything, or after
  choosing a file, asks "Discard changes?" with Stay / Discard. If nothing was
  changed the form closes immediately. After a successful save there is no prompt.

### Other documents

- You give it a **title** (required, up to 100 characters) and, if you like,
  **notes**. The title is its name everywhere: lists, detail page, car pages,
  deadlines and reminders. The detail page also shows the notes.
- A **file is required**, at most **5 MB**: PDF, photo (JPG, PNG, WebP), Word,
  Excel, PowerPoint, OpenDocument text or spreadsheet, RTF, TXT or CSV. Archives,
  web pages, programs and files with macros are refused. Photos that are too big
  are shrunk first. Choosing an Office or text file switches the type to "Other"
  by itself. Office and text files are only downloaded, never previewed.
- Dates are optional and **"no expiry" is on** from the start. Files are not
  read automatically.
- Each one with an expiry date has its own deadline and its own reminders; one
  never hides or replaces another, and there is no "Renew" button.
- **The car is optional.** "No car" is a choice in the vehicle field. Adding from
  the Documents page starts on "No car" (or on the car the list is filtered to);
  adding from a car keeps that car. A user with no cars can add such documents.
  They are private: only you see them, not the people you share cars with, and
  they stay when a car is deleted. Deleting your account removes them.
- Only the car's owner can take a document off a car. Business accounts have no
  documents without a car.
- You can keep at most **20 other documents per car**, and **20 without a car**.
  The other types have no limit.

### Vignettes for other countries

A car can hold vignettes for several countries at once. Most cars only ever
have the Romanian one, but a trip abroad may need a Hungarian, Austrian or
Bulgarian vignette too, and those shouldn't be mistaken for the Romanian one.

- When the type is a vignette, a **Country** picker appears, set to Romania by
  default. If you don't touch it, nothing changes compared with before.
  Countries on offer: Romania, Hungary, Austria, Bulgaria, Czechia, Slovakia,
  Slovenia, Switzerland and Moldova, each shown with its flag.
- Once you pick another country, a row of **quick periods** appears, matching
  what that country sells (e.g. Hungary: 1 day / 10 days / 1 month / 1 year;
  Bulgaria: weekend / 7 days / 1 month / 3 months / 1 year). The usual one is
  already selected. Picking a period, or changing the start date, fills in
  the end date. The end date stays editable, and a period only shows as
  selected while the dates still match it.
- A vignette has **no status to pick**. Its state comes from the period you
  enter and shows as a single icon next to "Validity". Hover or tap it for the
  wording:
  - valid (green), with the days left;
  - expiring soon (amber, Romanian vignette only);
  - expired (red);
  - not started yet (blue), with its start date;
  - ended (grey, a foreign vignette past its end).

  The icon updates as the dates change.
- Attaching a scan or PDF of a vignette also recognises **which country** it's
  for.
- The overlap warning only compares vignettes for the **same country**. A
  Hungarian vignette next to a Romanian one is not a clash.
- **Every vignette looks the same, Romanian or foreign.** Wherever one appears
  — the document list row, the detail page, the car's Documente tab, the
  garage car's flag pills, and the car hub's "Stare & scadențe" card — it
  carries its country's **flag and code**, e.g. "Vinietă · HU", and the same
  badge/pill style. The Romanian one keeps the name "Rovinietă" and its own
  flag (RO); nothing about its layout differs from a foreign one any more.
- **A foreign vignette is a travel document, not the car's vignette** — it
  never counts toward the car's expiry strip, never shows as
  "expiring", and never offers "Renew". Once its end date passes, it reads
  **"Ended"** in a neutral grey instead of a red "Expired".
- **Once a vignette's validity window ends — Romanian or foreign — it stops
  being an upcoming/overdue deadline.** It disappears from the car hub's
  "Stare & scadențe" card, the garage/sidebar attention panel and the car's
  flag pills, the same day its "days left" would otherwise turn negative.
  Unlike RCA/ITP, a vignette never lingers there as a red "overdue" row — a
  trip (or a sticker) running out just isn't a pending task any more. It keeps
  reading **"Expired"** (Romanian) or **"Ended"** (foreign) on its own row and
  stays visible as history in the documents list and the car's Documente tab
  (behind "Show history" once a newer one supersedes it, same as any other
  document type) — it just no longer shows up as something to act on.

### The document list

- Most recently added document first, regardless of type, car or expiry date.
- One row per document, showing type, vehicle (with license plate), expiry
  date, days remaining, and a progress bar for how much of the validity period
  has already elapsed.
- Documents that are **expired** get a "Renew" button and expiring ones get a
  "Schedule" button — both jump straight into editing that document.
- **"Expiring soon" scales with the document's validity period**: it starts at
  about 10% of the period before the end, rounded to whole days, at least 1
  day and at most 30. A 1-year RCA warns 30 days ahead, a 90-day vignette 9
  days, a 30-day one 3 days, a 7-day one 1 day. A document without a start date
  uses 30 days. The same rule drives the car hub deadlines and the garage's
  attention panel.
- **Continuous coverage**: if you already added the next document of the same
  type and it starts right after the old one ends (the same day or the next
  day), no expiry warnings are shown for the old one. Warnings, the car hub
  expiry strip, the garage attention panel and the car hub deadline all refer to the
  end of the continuous coverage. A gap of two or more days between the two
  still warns about the old one. The old document itself keeps its own bar and
  days left in the document lists.
- A document that lost an overlap decision is marked **inactive**, so it's
  visibly not the one currently in force.
- A document with an attached file shows a **paperclip with the file's name**,
  and a **download** button on the row, so the scan can be saved without opening
  the document first.
- Documents without a car show "No car" instead of the vehicle, and the vehicle
  filter has a "No car" choice for them.
- Filter by vehicle, type and status, and search freely. The search also
  matches the attached file's name and a vignette's country (code or name).
  Once any foreign vignette exists, the type filter lists vignettes per country
  (with flags), so one trip's vignettes can be picked out on their own.
- Every row is the same at any width: tap it to open the document, with **edit**
  and **delete** on the row (and by swiping on touch), plus **download** when a
  file is attached.
- Adding a document is the **+** button in the top bar on desktop, and the
  floating button on mobile.
- Pull down to refresh.

Opening Documents from a bottom-bar button set to "Toate mașinile" (All cars) shows the documents of all cars at once, and the vehicle filter lets you narrow the list to a single car. Opening it from a car-specific shortcut starts filtered to that car instead.

### Viewing one document

Shows every field the type carries, the expiry status with days remaining,
and — if a file is attached — a **preview of it inline** (PDF or image, on wide
screens) plus **download** (saves it under its original name) and **open**
(shows it full-screen: a new tab in the browser, the in-app browser in the
mobile app). If the file can't be reached, that's said in place of the preview
instead of showing an empty frame. The top bar carries **edit** and **delete**
as round icon buttons, next to the back button.

### Per-car documents

A car's own page has a Documente tab showing only that car's documents, with the
same paperclip marker and download button per row. Adding from there uses that
car automatically and the form doesn't show a vehicle field at all — the vehicle
picker only appears when adding from the global Documents screen.

### Continuous coverage (combined bar)

When a document is about to expire and the next document of the same type starts at most one day
after it (or overlaps it) - for example a renewed RCA bought in advance - the two form a
coverage chain. The car's "Status & deadlines" card then shows one combined bar for that
deadline: one segment per document with a small gap at the handoff, a "Combined - N documents"
chip, a caption "Temporary view: continues with the next document from <date>", and the total
days of real coverage left. This is a temporary view: once the first document ends the chain
simply continues with the next one. Warnings and the expiry alert follow the end of the chain.
The documents themselves keep their own bar and days in the lists. Under the expiring
document's row a one-line hint says "Continued by the next document - covered until <date>".
On its detail page the document keeps its own days remaining, plus a small block with the
combined bar and "Continuous coverage: N days left in total (until <date>)".

If a newer document of the same type exists but starts two or more days after the current one
expires (a gap), the combined bar is not used. Instead the app stops warning about the current
document altogether: alerts, the car hub's expiry strip, the car list and the "Status & deadlines" row all
follow the newer document. That row shows the newer document's days left and a small neutral note,
"Next document starts on <date> - N days uncovered", so the gap is visible without an alert.

### Limits on AI scanning

Reading a document from a photo or PDF uses AI, which is subject to fair-use
limits (a per-minute rate and daily and monthly budgets per person, plus a
global daily cap). Normal use is never affected. If a limit is reached, the
scan pauses with a polite message saying when it becomes available again, and
the form stays fully usable for typing the details by hand. Scanning exactly the
same file again within 7 days returns the earlier result instantly and doesn't
count toward any limit. Digital PDFs that the app can read without AI are never
counted. When you get close to your daily or monthly budget you see a one-time,
gentle heads-up.

## Implementation

- **Attaching files**: the backend accepts an upload for a document, maintenance record, car or
  journal entry only from a user who can access it (checked when the upload is requested and when it is
  confirmed).

- File picking in the form: the upload control is the shared `<app-image-source-picker variant="split" [fullWidth]="true">` (`galleryAccept` pdf/jpg/png/webp, plus the Office/text extensions while the type is OTHER or not chosen; a `<p class="upload-zone-existing">` with `documents.form.uploadHint` or `uploadHintOther` sits under it; `documents.form.dropTitle` is now unused). It owns the camera/gallery buttons and desktop fallback, no drag & drop; the page only handles `(filesSelected)` -> `onFilesSelected` -> `setFile` (no own zone, buttons or drag handlers). The "current file / view" note for an existing document sits under the picker.
- Add/edit form (`documents-form/`): every input uses the shared `<app-form-field>`
  (dropdowns projected, amount + currency as one field with the currency dropdown in
  the `fieldSuffix` slot, dates built-in). No local field CSS; `save()` calls
  `revealInvalidFields(this.form, this._elRef)`. Specific required messages come from
  `documents.form.errors.*` via `errorMessages`. Checkboxes and the upload zone stay
  custom. Spacing between fields is a flex/grid `gap` in the component SCSS.

**Vehicle picker default (documents-form).** The form already had a required `<app-dropdown>` on `car_id` (hidden when opened with `?carId=`). Add mode preselects the first selectable of `?preferCarId=` (the list's car filter, sent by `documents-list`; unlike `?carId=` it doesn't lock the picker), `NavigationPreferencesService.defaultAddCarId()` (ongoing trip's car) and `favoriteCarId()`, else the first selectable car (`_applyDefaultCar`), and `selectableCars` excludes SOLD and VIEWER-role shared cars (`BootstrapFacade.sharedCars$`). Extraction may still override the car while the control is not `dirty`.

**OTHER documents and documents without a car.**
- `Document.title` / `notes` are used by OTHER only. `car_id` is nullable; `user_id` (FK User, cascade) is set only when `car_id` is null, and a DB CHECK requires one of the two. The CHECK, the columns and a partial unique index on `DocumentReminderSent` are in `prisma/sql/2026-12-30-document-other-title-notes.sql` (additive, idempotent); it must be applied on test/prod before the backend that needs it, and the backend goes out before the frontend.
- File rules: backend `upload/document-upload.rules.ts` (enforced at upload request, at confirm with the real R2 size, and on the legacy multer route; extension must match MIME), mirrored by `shared/utils/other-document.util.ts`, which also derives the MIME type from the extension because browsers report it unreliably. Office/text links are always signed as attachment.
- Limit: `document/other-document-limit.ts`, counted inside the writing transaction under a `pg_advisory_xact_lock` per car or per user; 400 with `code: OTHER_DOCUMENT_LIMIT`.
- Access: `document/document-access.ts` (`canAccessCarlessDocument`: the `user_id` only, never in a business session), used by the document, upload and snooze services. Removing a document from a car needs car ownership (403 `DOCUMENT_CARLESS_OWNER_ONLY`); putting it on a car needs access to that car.
- Frontend: the form's "no car" value is `NO_CAR`, sent as `car_id: null`; the list's car filter value is `'none'`. `customDocTitle()` supplies the name; it is shown through a plain label field, never passed to Transloco as a key. Status utilities never group OTHER, and each has its own deadline key `doc:OTHER:<id>`.

**Public API: `index.ts`** exports `DOCUMENTS_ROUTES`, `DocumentsFacade`, `DocumentsState` and `provideDocumentsCarPage` — used by `cars/` (for route paths) and by the shell to provide the NGXS feature and the car-page contribution. The route array and lazy-loaded pages are not exported.

**Car page contribution**: `documents.car-page.ts` (`provideDocumentsCarPage()`, see `core/car-page/FEATURE.md`) contributes the Documente hub tile/subnav entry (with its expiring-vs-total `subLabel`), the "upload document" "…" sheet action, and a `CarDeadlineSource` (`id: 'documents'`) for the car hub's "Stare & scadențe" card and compact expiry strip. The tile's own page component, `CarDocumentsComponent` (`car-documents/`), and its route (`documents.car-tab.routes.ts`, mounted at `cars/details/:id/documents`) moved here from `features/cars/` in the 3d-2 refactor — it uses `DocumentsFacade.documents$` (filtered to its own `car_id`) plus `CarDetailsFacade.currentCar$` (cars' barrel, for the car name in its subtitle/empty-state text) instead of a `cars`-owned per-car document load. The deadline source's `buildDocumentDeadlineItems()` (`document-deadline-items.util.ts`) is the documents half of the old combined `shared/utils/deadline-items.util.ts#buildDeadlineItems` — it reads `BootstrapFacade.documents$` (already loaded per car at bootstrap, no dedicated fetch) and `CarDetailsFacade.currentCar$` (for the RCA/ITP/ROV car-row fallback fields).

**Feature switch:** the backend's `DocumentController` (`/document/**`) is tagged `@Feature('documents')` — a business organization with that key off gets 403 `FEATURE_DISABLED` on all document endpoints, and bootstrap (`GET /app-data/initial`) returns `documents: {}` without querying. The one exception is `POST /document/extract`, which carries a handler-level `@NoFeature()` override because it's also used outside this feature (car registration's talon scan, the sale-contract wizard's ID scan, and the fuel/charging/odometer photo-scan flows). See `ACCOUNT-CONTEXT.md`, "Feature switches".

**Frontend** — `history-auto-utility-fe/src/app/features/documents/`

- `documents-list/` (`DocumentsListComponent`) — the list page. Signal-based
  (`filteredDocs()`, `selectedCarId()`, `selectedType()`, `selectedStatus()`,
  `searchQuery()`). `applyFilters()` always sorts the result by `id` descending
  (no `created_at` column on `Document`, so insertion order via `id` is the
  only "newest first" signal available) — independent of whatever order the
  backend returns. One row component at every width: the shared
  `<app-document-list-row>` (over `<app-action-list-row>`), which emits
  `action` (`view` / `edit` / `delete`) and `download`. Projects its "add"
  button into the shared shell header's end slot; the mobile FAB (`ion-fab`) is
  the mobile equivalent.
  - **Car filter from the route.** The page reads the `?carId=` query param on
    every entry, not just the first: `_applyCarIdParam()` runs from `ngOnInit`
    and from `ionViewWillEnter` (the routed page is cached by
    `IonicRouteStrategy`, so a second visit doesn't re-init). It only acts when
    the value differs from the last applied one, so it doesn't clobber a filter
    the user changed by hand. With a `carId` it sets `selectedCarId()` to that
    car; without one it resets `selectedCarId()` to "all" (Toate mașinile).
    The bottom-bar Documente slot for "all cars" (stored as `documents:all`)
    targets this page with no `carId`, which is why it always lands unfiltered.
- `documents-form/` (`DocumentsFormComponent`) — one component for both `add`
  and `:id/edit` (`isEditMode` = "was an `editDoc` resolved from the route").
  Notable pieces:
  - `docTypeFormFields()` (from `shared/config/document-type.config.ts`) drives
    which optional fields render — the form group always holds them all, the
    template just hides the ones that don't apply.
  - `no_expiry` / `itp_two_years` are UI-only controls: `toggleExpiryValidation()`
    adds/removes the `expiry_date` validator, and `applyDefaultDates()` seeds
    the date pair per type on create.
  - `setFile()` → `DocumentExtractionService.extract()` — only in add mode, and
    only for `EXTRACTABLE_MIME_TYPES` (PDF/JPEG/PNG/WebP, mirroring the
    backend's own set). Images are downscaled first (`resizeImage(file, 1600,
    0.7)` — deliberately smaller/lossier than the car-photo resize, since this
    copy is only sent to the extractor and never stored). `applyExtraction()`
    maps `ExtractionResultDto.fields` onto form controls; a `503` is surfaced
    separately (`extractionServiceUnavailable`) from a generic failure.
  - `confirmOverlap()` — the two-step overlap dialog (warn → pick the active
    one). Losers go through `DocumentsFacade.deactivateDocument()`, which
    patches `is_active: false` and dispatches `PatchDocumentSilently` so the
    list updates without a reload.
  - The file upload is a **second** request after the save
    (`DocumentsFacade.uploadFile(id, file)`), using `getLastSavedId()` on
    create — so `uploading` is a distinct flag from `submitting`.
- `document-detail/` (`DocumentDetailComponent`) — read-only view; builds a
  `vm` (doc + car + `isPdf` + `fileSizeLabel` + `isActive`) and projects
  **edit + delete** into the shared header's end slot. The preview iframe/img
  does **not** use `doc.file_url`: it asks `DocumentFileService` for a fresh
  link once per document (`_loadFileLink`), and `downloadFile()` / `openFile()`
  each fetch their own.
- `state/` (`documents.facade.ts`, `.actions.ts`, `.state.ts`) — NGXS state
  wrapping the generated `DocumentService` client. `loadAll()` hydrates from
  `BootstrapState` when the bootstrap payload is still within
  `BOOTSTRAP_TTL_MS`, and only hits the API otherwise
  (`HydrateFromBootstrap` vs. `LoadAll`).
- `documents.routes.ts` / `documents.routes.const.ts` (`DOCUMENTS_ROUTES`).

**Shared, but central to this feature**

- `shared/config/document-type.config.ts` — `DOC_TYPE_CONFIG` (label/icon/color
  per type), `DOC_TYPE_FORM_FIELDS` + `docTypeFormFields()` (which optional
  fields a type shows), `docTypeConfig()` (with an unknown-type fallback). This
  is the single source of truth for "what is a document type" — add a type here
  rather than in a component.
- `shared/utils/document-status.util.ts` — `calcDocStatus()` (valid / expiring
  / expired / no-expiry + days left; pass `issue_date` as the 2nd argument so
  "expiring" uses `expiringWindowDays()` — ~10% of the period, clamped to 1–30
  days, 30 when the period is unknown), `getDocValidity()` (the same pick as
  `getDocExpiry()`, plus the issue date), `calcDocProgress()` (% of validity
  window elapsed), `docCtaFor()` (the Renew/Schedule button), `getDocExpiry()`
  (preferring the active document of a type), `docUrgencyClass()`,
  `supersededDocumentIds()` (per car/type/vignette country: every expired
  document when a not-expired one exists, else every expired one but the latest.
  It's used only by the car's Documente tab, to move them behind its "show
  history" toggle; the main list here shows everything). Used by the
  list, the detail view, the car hub's deadline widget and the sidebar's
  attention panel — don't recompute expiry status locally.
- `shared/component/doc-type-badge/` — the type chip.
- `shared/component/document-list-row/` — the one document row, used by both the
  documents list and the car's Documente tab. It renders the attachment chip
  (`document.file_url` + `file_name`) and the trailing download button, and
  emits `download`; the row's view/edit/delete come from the generic
  `shared/component/action-list-row/` underneath it. `doc-expiry-row/` is the
  older row it replaced — still in the tree, no longer used by any template.
- `core/document-extraction.service.ts` — a thin wrapper over the generated
  client's extraction endpoint, so callers outside this feature (notably
  `cars-form`'s "scan the registration certificate") don't inject the documents
  API directly.
- `core/upload/upload.service.ts` — file upload/read-URL plumbing.
- `core/document-file.service.ts` — the read side of a document's attached file:
  `getLink(id, 'inline' | 'download')`, plus `download()` and `open()` which
  route the resulting URL to the right place per platform (`Browser.open` on
  native, `location.href` / `window.open` on the web). Hand-written on top of
  `HttpClient` rather than regenerated into `autogenapi` — same as
  `core/upload/upload.service.ts`.

**Backend** — `history-auto-utility-be/src/modules/document/`

- `document.controller.ts` (`@Controller('document')`) — `GET all`,
  `POST /`, `GET :id`, `PUT :id`, `DELETE :id`, `GET car/:carId`,
  `GET :id/file?mode=inline|download` (a fresh link to the attached file),
  `POST :id/upload` (legacy disk-based attach — see below), and `POST extract`
  (read a file, return suggested field values — stateless, creates nothing).
- `document-extraction.service.ts` + `parsers/` — the deterministic parsers for
  known document layouts; `gemini-extraction.service.ts` is the AI fallback.
  The RCA regex parser is tuned for `pdf-parse` output where table cells are
  glued together without whitespace (e.g. `Seria RO/26/J26/JANr. 096171237`,
  `de la29.12.2025până la28.12.2026`, `1283,75 LeiClasă Bonus-MalusB1`); owner
  id is read from the `C.U.I. / C.N.P. Proprietar` label (never the listed
  driver's CNP). When `policy_number`, `valid_from` or `valid_until` is still
  empty after the parser, `extract()` falls through to Gemini and merges
  (`{...ai, ...regex}`), and returns the regex-only result if the AI step
  errors (quota/outage). Verified 2026-10-23 against a Grawe/PINT.RO policy.
  `SUPPORTED_MIME_TYPES` there is what the frontend's
  `EXTRACTABLE_MIME_TYPES` mirrors — keep the two in sync.
  `document-extraction.prompt.ts`'s `KNOWN_DOCUMENT_TYPES` is the single list
  of types the AI path can return — add a new type there (and its prompt
  section) to make it extractable. The deterministic `RcaParser.canParse()`
  explicitly excludes text containing "casco" unless an RCA-specific marker
  is also present, since "poliță/certificat de asigurare" alone appears on a
  CASCO policy too — otherwise a text-based CASCO PDF would've been
  misclassified as RCA before ever reaching the AI path, which does know the
  difference.
- Prisma model `Document`: `car_id` (nullable), `user_id`, `title`, `notes`, `document_type`, `issue_date`,
  `expiry_date` (both nullable — a null `expiry_date` is what "no expiry"
  means), `provider`, `policy_series`, `policy_number`, `premium`, `currency`,
  `bonus_malus_class`, `status` (defaults `"Active"`), `policyholder`,
  `cnp_id`, `file_url`, `file_name`, `file_size`, `is_active` (defaults
  `true`), `supplier_id` (nullable FK into the supplier directory, see
  `features/supplier/FEATURE.md`; `onDelete: SetNull`), and the `car`
  relation (`onDelete: Cascade` — deleting a car takes its documents with
  it; documents without a car are not affected). There is **no `no_expiry` and no `itp_two_years` column**; both are
  form-only controls.

### How the attached file is stored and read back (2026-09-09)

- **Uploads go straight to Cloudflare R2**, never through the API: the form
  calls `UploadService.uploadFile(file, 'document', docId)` → `POST
  /upload/request` (signed PUT URL + a `PENDING` `uploaded_files` row) → browser
  `PUT` to R2 → `POST /upload/:fileId/confirm`, which flips the row to
  `UPLOADED` **and** writes the object key into the document's `file_url`
  (+ `file_name`, `file_size`). `document/:id/upload` (multer → `uploads/documents/`)
  is the pre-R2 path, still mounted but not used by the app.
- **`Document.file_url` holds an R2 object key, not a URL.** `toDocumentDto()`
  signs it into a temporary GET URL on every read (`resolveFileUrl`), so what
  the frontend holds in state is already stale-able — an hour after the read it
  is a dead link. That is why nothing user-facing links to `doc.file_url`
  directly any more: it's only good as a "has a file" flag, and every click
  fetches `GET /document/:id/file` for a fresh one. **Don't put `doc.file_url`
  into an `href`/`src` again.**
- **`GET /document/:id/file` also carries the access check** the rest of the
  document endpoints still lack (owner or accepted share, matched on the car;
  the owner alone for a document without a car),
  and resolves the three shapes `file_url` can have: an R2 key (signed), a
  legacy `/uploads/...` disk path (prefixed with `API_BASE_URL`, since a
  relative path resolves against the app host — and against nothing at all in
  the native build), or an absolute URL (returned as-is).
- **`mode=download` is what makes "Download" actually download.** The URL is
  signed with a `ResponseContentDisposition: attachment` override
  (`StorageService.createPresignedGetUrl`'s third argument), because the HTML
  `download` attribute is ignored cross-origin — R2 is a different origin, so
  the old `<a download>` could only ever open the file, and on native did
  nothing at all.
- **NGXS success handlers patch state before they `await` a toast.** The form
  reads `lastSavedId` the moment the create dispatch completes, to attach the
  file to the document it just created. `createSuccess` used to `await
  toast.present()` first, so the read came back `null` and `finishSave()`
  skipped the upload without a word — which is why no document file was stored
  between 2026-06-08 and 2026-09-09, even though the R2 plumbing worked. Keep
  `patchState` first in any handler whose state a caller reads on completion.
- **The file is attached by a second request after the save**, so the form
  refreshes bootstrap *again* on upload success — otherwise the cached document
  keeps an empty `file_url` and the list shows no clip until the 5-minute TTL
  expires.
- **Deleting a file (`DELETE /upload/:id`) now clears the owning document's
  `file_url`/`file_name`/`file_size`**, so a row can't advertise a clip for an
  object that is gone from the bucket.

### Vignette countries (2026-09-26)

- **`Document.country`** (nullable `String`, ISO 3166-1 alpha-2) exists only for
  `ROV`. **Null means RO**: every vignette created before the column existed has
  a null value, so no migration was needed. New ones are saved with an explicit
  code (`'RO'` included), and other types always get null. Always read it
  through `vignetteCountryOf()` so both forms are treated the same.
- `shared/config/vignette-country.config.ts` is the single source of truth:
  `HOME_VIGNETTE_COUNTRY`, `VIGNETTE_COUNTRIES` (code + quick periods +
  `defaultDuration`), `isForeignVignette()`, `vignetteExpiryFor()` (a day-count
  period is inclusive, so 10 days from the 12th ends on the 21st), and
  `countryFlagEmoji()`.
- **Keeping foreign vignettes out of the "car's vignette"** (the RCA/ITP-style
  expiry strip, "Renew" CTAs) happens in the shared utils, not per screen.
  `getDocExpiry()`/`getDocValidity()` skip them, so anything reading "the car's
  ROV" (the RCA/ITP/ROV fallback fields) only ever sees the
  home one.
- **Every vignette — home and foreign — is rendered and dropped the same way**
  (2026-10-08). Two shared builders do this, each producing one row per
  country, never an "overdue" one, and never once `daysLeft` goes negative:
  - `document-deadline-items.util.ts`'s `vignetteDeadlines()` — the documents
    half of the car hub's "Stare & scadențe" card (see `core/car-page/FEATURE.md`).
    `collectDocSources()` excludes `ROV` entirely (no more car-row
    `rov_expiry_date` fallback there); `vignetteDeadlines()` picks the
    longest-lasting home document (or the car-row fallback when there's no
    uploaded one) plus every foreign one, and drops any whose `daysLeft` is
    negative or null — home included. The home row keeps key `doc:ROV` (same
    as before, so saved manual order/dismissed state isn't reset) and
    `alert: true`; it still warns as it nears expiry, it just no longer shows
    `overdue` once past it, since by then it isn't in the list at all. Foreign
    rows are unchanged: key `doc:vignette:<id>`, always `state: 'ok'`,
    `alert: false`. Both get `countryCode` set (`HOME_VIGNETTE_COUNTRY` for the
    home one), which is what puts the flag on the hub card.
  - `shared/utils/document-status.util.ts`'s `activeVignettes()` (was
    `activeForeignVignettes()`) — the flag pills on the car cards/rows
    (`car-row-item`, `car-list-item`). It no longer filters to foreign only;
    the home vignette is just another `{ country: 'RO', daysLeft }` entry,
    rendered through the exact same `doc-pill` markup (flag + days, no
    separate icon+text pill any more) as a foreign one. Both components keep
    `HOME_VIGNETTE_COUNTRY` only to pick the pill's tooltip text
    (`documents.types.ROV` vs `ROV_FOREIGN`).
  - `shared/utils/attention-items.util.ts`'s `buildAttentionItems()` (the
    garage/sidebar attention panel, i.e. the "first screen") additionally skips
    a `ROV` entry once `daysLeft < 0` — RCA/ITP keep showing there past expiry
    (still relevant until renewed), but an expired vignette doesn't belong in
    a "needs attention" list, so it simply isn't added.
  - The backend e-mail reminders (`document-reminders.service.ts`) already only
    ever fire for `daysLeft >= 0` (`DOC_FIELDS`/`checkExpiringDocuments()`), and
    read `Car.rov_expiry_date` only — never `Document` — so no change was
    needed there; nothing sends an "expired vignette" reminder, before or
    after this change.
- The calm status is a view concern. `document-list-row`, `document-detail`,
  `documents-list` and `car-documents` each map expiring→valid for a foreign
  vignette, and expired→`ended` (neutral) or sort it last, and never show a
  CTA. `calcDocStatus()` itself is unchanged.
- **Flags are inline SVG** (`shared/component/country-flag/`: `<app-country-flag>`
  for the flag alone, `<app-country-tag>` for flag + code). Emoji flags don't
  render on Windows. The one exception is the native `<select>` on touch
  devices, which can only hold text: `<app-dropdown>` options accept an optional
  `flag` code and show it as SVG in the custom panel and trigger, and as an
  emoji in the native picker (fine there, since that's always a mobile OS).
- Extraction: the Gemini schema has a `vignette_country` field and the prompt
  lists foreign vignette names. `applyExtraction()` sets the country from it.
  When the document carries no end date, the country's default period is
  applied.
- ROV has no status control. The form hides the `status` dropdown for it and
  never sends `status`, so the backend default "Active" stays. The
  `vignetteValidity` getter derives the Validity icon from
  `issue_date`/`expiry_date` via `calcDocStatus()`, with foreign vignettes
  never "expiring" and "ended" instead of "expired".
- The type picker labels ROV "Viniete"
  (`DOC_TYPE_CONFIG.ROV.pickerLabel`) so people can find the option. Everywhere
  else `docLabelKey(doc)` names a single document: "Rovinietă" for RO and
  "Vinietă" for any other country.

### Currency conversion (BNR)

- **Frontend:** the currency is an `<app-dropdown>` fed by
  `shared/config/currency.config.ts` (`COMMON_CURRENCIES` = RON/EUR/USD/MDL,
  `DEFAULT_CURRENCY` = RON, the ultimate fallback). A new document's currency
  comes from `DefaultCurrencyService` (`core/currency/FEATURE.md`: device time
  zone, then language region, then RON), applied on type change, ITP defaults and
  scans that return a premium without a currency; an existing document saved
  without a currency still reads as RON. A currency outside the list (e.g. the
  detected GBP) is appended via the same mechanism: a document whose saved currency isn't in the list
  gets it appended, so nothing is lost. A searchable "other currencies" option
  is a planned follow-up. The form never sends `exchange_rate`, so every
  conversion today comes from BNR. `document-detail` renders `premium_ron` and
  the rate line only when the currency isn't RON.

- **Columns on `Document`** (all nullable, all computed server-side in
  `document.service.ts`, returned on `DocumentDto`):
  - `premium_ron`: `premium` in RON, rounded to 2 decimals.
  - `exchange_rate`: RON per 1 unit of `currency`. BNR's `multiplier` is
    already divided out, so HUF is ~0.0145, not 1.4455.
  - `exchange_rate_date`: the BNR publication date of the rate (`<Cube date>`),
    not the save time. For a weekend or holiday this is the last banking day
    before the transaction.
  - `exchange_rate_source`: `'BNR'` or `'MANUAL'`.
- **Create:** if there's no premium, all four are null. For RON (or no currency),
  `premium_ron = premium`, rate `1`, and date/source are null. Any other currency
  uses the client's `exchange_rate` if one was sent (source `MANUAL`, date =
  issue date or today). Otherwise it uses the **BNR rate in force on the
  transaction date** (source `BNR`).
- **Transaction date = `issue_date`** ("Valabil de la", the day it was paid), or
  today when there is none. The rate is the one BNR published that day, or the
  last one published before it (weekends, holidays, Jan 1–2 fall back into the
  previous year). A future date gets the latest published rate. The user asked
  for this on 2026-09-26: converting at the save-day rate "isn't objective".
- **The client can send only `exchange_rate`** (`CreateDocumentDto`/`UpdateDocumentDto`,
  optional and positive) as a manual override. The other three fields are never
  accepted from the client.
- **Update recomputes only when the price actually changed.** That means
  `premium`, `currency` or `exchange_rate` is in the payload *and* differs from
  the stored value, so editing an unrelated field never moves an old document to
  today's rate.
  - An echoed identical value is not a change. Currency is compared
    case-insensitively, with empty meaning RON.
  - Removing the premium clears all four.
  - If only `premium` changed and a rate is already stored, that
    rate/date/source is kept and only `premium_ron` is recomputed.
  - A currency change triggers a fresh lookup.
  - **An `issue_date` change re-rates a BNR conversion** at the new date. A
    `MANUAL` rate is kept, since it's the user's own number.
  - `exchange_rate: null` counts as a change only when the stored source is
    `MANUAL`. It means "drop my override and use BNR". A client that always
    sends null won't re-rate BNR documents.
- **Failure never blocks the save.** If BNR is unreachable or doesn't list the
  currency, the document is saved with the four fields null and a warning is
  logged. Nothing retries later on its own. The next price edit, or a save with
  a manual `exchange_rate`, fills them in.
- **Rate source: `src/modules/exchange-rate/`** (`ExchangeRateModule`,
  `ExchangeRateService.getRonRate(currency) → { rate, date } | null`, never
  throws). It's reusable, but so far only `DocumentModule` imports it.
  - The signature is `getRonRate(currency, onDate = today)`.
  - It reads BNR's **year files**,
    `https://curs.bnr.ro/files/xml/years/nbrfxrates<YYYY>.xml`. There is one per
    year back to 2005, each with every banking day, and the current year's file
    runs up to the latest published day. It uses global `fetch` with an 8s
    timeout.
  - If the current year's file can't be fetched, it falls back to the daily feed
    (`curs.bnr.ro/nbrfxrates.xml`, then `www.bnr.ro/…`) for the latest rate. As
    of 2026-09-26 the `www.bnr.ro` URLs redirect to the HTML homepage, so
    `curs.bnr.ro` is the host that works.
  - It parses with a regex (`parseBnrXml` returns every `<Cube>`, oldest first;
    no XML dependency).
  - Past years are cached in memory forever and the current year for 3h.
    Concurrent requests for a year share one fetch.
  - After a failed fetch it waits 5 minutes per year before trying again, and
    serves the stale snapshot meanwhile.
- Backfill: on **dev**, the 41 existing RON-priced documents were given
  `premium_ron = premium` and rate `1` by hand (2026-09-26). No non-RON priced
  documents existed there. Test/prod will need the same one-line `UPDATE`, plus
  a real BNR lookup at `issue_date` for any non-RON rows, when this ships.

### Coverage chain UI

- Chain logic: `getCoverageChain`/`coverageChainFor` in `shared/utils/document-status.util.ts`
  (plus `continuedUntilFor`, the ISO chain end for a doc that is in a combined chain but not last).
- `shared/component/coverage-bar/` (`<app-coverage-bar>`, see its FEATURE.md) renders the combined
  bar. Used by the car hub deadlines (`cars-details`, from `CarDeadlineItem.coverage`) and the
  document detail info block (`DocumentDetailVm.coverage`, `compact`). `doc-expiry-row` does not
  render deadline items, so it is unchanged.
- `document-list-row` takes `continuedUntil`, filled by `documents-list` and `car-documents` per
  row (chain computed over the same car's documents); the row's own bar/days are untouched.
- i18n: `documents.detail.coverage.*` (en/ro/ru).
- Gap case: `CoverageChain.warnTarget` = latest-expiry active doc expiring after the chain end
  (else `last`); `CoverageChain.gap` ({ start, uncoveredDays }) is set when that doc is not joined
  to the chain. `getDocValidity()` (attention items, car list expiry) uses `warnTarget`.
  `buildDocumentDeadlineItems` builds the item from the newer doc alone (no `coverage`), and sets
  `CarDeadlineItem.nextDocGap`; `cars-details` renders it as a muted `.vd-deadline-gap-note`
  (`cars.details.hub.deadlines.nextDocGap` / `nextDocGapOne`). Document list rows do not show a
  gap hint. The backend notifications target the newest doc regardless of gap.

### Notes / decisions

- **Coverage chain (2026-10-29).** `shared/utils/document-status.util.ts` exports
  `getCoverageChain(docs, docType, opts?: { country? })` -> `CoverageChain | null`
  (`docs` anchor first, `anchor`, `last`, `start`, `end`, `daysLeft` (ceil, as
  `calcDocStatus`), `progressPercent`, `isCombined`, `segments[{doc,startPct,endPct}]`,
  `handoffDate`) and `coverageChainFor(doc, allDocsOfCar)`. Rule (mirrors the
  backend): consider active docs of the type with an expiry (ROV: one country,
  home RO by default); anchor = doc covering today (latest expiry), else the
  latest-expiry doc; then repeatedly add the doc with the latest expiry among
  those expiring after the chain end and with no issue date or issue date <= chain
  end + 1 day. `getDocValidity()` (so `getDocExpiry`, `buildAttentionItems`) now
  returns the chain end (issue date of the last doc, for the warning window).
  `buildDocumentDeadlineItems` takes daysLeft/state/progress from the chain and
  sets the optional `CarDeadlineItem.coverage` (`combined`, `segments`, `handoffDate`,
  `docCount`, `end`) when the chain has several docs; the car hub banner
  (`getNextExpiry`) derives from those items. Per-document rows keep their own
  progress. `activeVignettes` (car list pills) is unchanged.

- **`is_active` is not `status`.** `status` is a user-set label
  (Active/Inactive/Expired) on the form; `is_active` is the app's own
  "this is the one currently in force for its type+car" flag, set by the
  overlap dialog. Expiry status itself is *derived* from `expiry_date` at read
  time (`calcDocStatus`), never stored.
- **"No expiry" is stored as a null `expiry_date`**, not as a boolean column —
  `no_expiry` exists only as a form control, and is re-derived when patching
  the form from an existing document.
- Extraction never overwrites a field the user has already typed with an empty
  value: `applyExtraction()` builds a patch of only the fields it actually
  found.

### Unsaved-changes guard (2026-10-23)

- Routes `add` and `:id/edit` use the shared `unsavedChangesGuard`
  (`core/navigation/unsaved-changes.guard.ts`), which calls the form's `canDeactivate()`.
  The confirm is `UnsavedChangesService.confirmDiscard(keyPrefix)` (`core/navigation/`, Ionic alert --
  fine here because this is a routed page), with the common `shared.unsavedChanges.*` texts (same as Istoric and the cars form). Browser/device Back, breadcrumb and close all go through router navigation, so the guard covers them;
  `beforeunload` covers tab close/reload.
- Dirty = `_stateSignature()` (form raw value + selected file name/size/mtime) differs from
  `_initialSignature`. The baseline is re-taken on every cars/documents emission while the form is
  still pristine, so the default car, the edit-mode document load and defaults are not edits.
  `finishSave()` sets `_allowLeave`; `ionViewWillEnter` resets it (cached page).

### AI usage guard

Extraction (`POST /document/extract`) runs through the shared AI usage guard
described in `history-auto-utility-be/src/modules/ai-usage/FEATURE.md`. The free pdf-parse / RCA path is never counted. A
re-scan cache hit (`document_extract`, same user + file SHA-256, 7-day TTL)
skips the quota check. Over-limit responses are HTTP 429 `AI_QUOTA_EXCEEDED`;
the frontend maps them through `core/ai-quota.service.ts` (`toastIfQuotaError`)
and the add/edit form keeps working for manual entry.

### Known gaps

- The form still renders its own `<h1>` page title in the content
  (`.form-title`) on top of the title the shared shell header shows, so the
  title appears twice on that page. Every other form page only keeps a
  subtitle inline (`.hau-page-subtitle`).
- There's no bulk action anywhere (no multi-select delete, no "renew all").
- **Deleting a document leaves its file in the bucket** — `DELETE /document/:id`
  removes the row (and with it the only reference to the key) without touching
  R2 or the `uploaded_files` record. Deleting the *file* through
  `DELETE /upload/:id` is clean; deleting the *document* is not.
- **One file per document.** `Document` has a single `file_url` column, so
  attaching a second file just overwrites the reference and orphans the first
  object. `uploaded_files` already models many files per context (that's how
  maintenance records hold several photos) — a multi-file document would read
  from there instead of from the column.
- The preview only renders at ≥900px; on a phone the file is reachable through
  download/open, not inline.
