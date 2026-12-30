# Jurnal (Blog)

## Functionality

Jurnal is a private journal laid out like a blog. It has two kinds of entries:

- **My thoughts** — personal ideas and notes, not tied to any car.
- **Car journal** — tied to one car, with optional category, mileage, cost and
  **series**.

Only the person who wrote an entry can see it, with one exception: a **trip
story**. Once its author publishes it, everyone who can open that trip (including
people the trip was shared with) sees it in their own Jurnal and can read it,
with the author's name shown. They cannot edit, delete or pin it. Drafts stay
visible to the author only, and someone who loses access to the trip loses the
story too. It appears in the personal account only.

### Getting to Jurnal

- The **Jurnal** menu entry opens the blog: tabs for personal thoughts and for
  each car (owned or shared with you).
- A car's own **Jurnal** tile opens the blog locked to that car. A new entry
  started there belongs to that car, with nothing to choose.

### Browsing

- The newest entry with a photo leads the page as a large card; the rest follow
  as cards with cover photo, title, the first lines, date, mileage, reading time
  and tags. Entries without a photo show as text cards. A compact list view is
  one tap away.
- Personal entries can be **pinned**; pinned ones sit in their own section on top.
- Search, a tag filter and sort order; car tabs add category chips and one chip
  per series. Choosing a series shows its parts from the first to the last.
- Edit, pin and delete are on each card (swipe in list view on a phone).
  Deleting asks for confirmation.

### Reading an entry

An article is a full detail page: on phones the bottom bar and its "+" are hidden, and the back button returns to where you came from.

Large cover, title, date, car, mileage, cost and reading time, then the story with
its photos (full width, or two side by side, with optional captions), any photos
not placed in the story, and the tags. Tapping a photo opens the fullscreen
viewer. Links to earlier entries open them inside the app.

An entry that belongs to a series shows "Part 2 of 5", the list of all parts,
previous/next, and **Write the next part**.

### Writing

- Pick **My thoughts** or **Car journal** (and the car). Write; add photos.
- The title is optional: left empty, the first words of the text become the title.
- Formatting on a phone: bold, italic, heading, bullet list. On a computer also:
  undo/redo, subheading, numbered list, quote, link, a **preview** of the final
  look and photo size (full / half).
- Photos upload as soon as they are picked. Tap one to make it the cover. "Add to
  text" puts it in the story and then becomes "Remove from text"; on a computer it
  can also be dragged (dragging again moves it). A photo is in the story at most
  once; if the cover is placed in the story it is not repeated at the top. Removing a
  photo from the entry removes it from the story too.
- **Captions**: every photo has an optional caption field next to it, on phone and
  computer. It shows under the photo wherever it appears: cover, text, gallery.
  Captions are written only by the author; the AI assistant neither writes nor
  changes them.
- **Details** (folded away on a phone): series, date, category, mileage, cost,
  tags.
- **Series**: choose an existing one for the car, or create one ("Restoring the
  sills"). Parts are numbered by entry date.
- What you write is kept automatically **on this device** until saved. If the app
  closes, opening the same form brings the unsaved writing back by itself, with a notice that has a way back ("saved version" / "start over").
- Publishing a new entry opens it. Going back to the blog lands on the tab that
  holds it (the car's, or personal thoughts).
- **✓** publishes; **Save draft** (hidden for already published entries) keeps it
  as a draft. Closing with unsaved changes asks first.

### AI assistant

Switched on per entry. Nothing is sent until the button is pressed, and nothing
changes until the suggestion is accepted; after accepting, one tap brings your own
text back.

| Option | My thoughts | Car journal |
|---|---|---|
| Fix mistakes (spelling, grammar, diacritics — words are not changed) | yes | yes |
| Arrange photos in the text | yes | yes |
| Write a complete version from a few notes and photos | **no** | yes, limited |

- A written post uses only the notes, the entry details, the photos and the
  car's earlier published entries. In a series it continues the story and may
  link to earlier parts. It also suggests a title, tags and a category.
- **Limit:** 3 written posts per day and 7 per week (weeks start Monday,
  Romanian time). Only successful ones count. Administrators can change both
  numbers. Corrections and photo layout don't use this allowance; they fall under
  the app-wide AI usage budget.

**Someone else's shared story** carries a "Shared" badge next to the author's name. From the list card or the article you can "Remove from my Journal" (only your list changes; the story can still be opened from the trip and added back there) or "Edit a copy", which creates your own draft with its text and photos and opens it in the editor. The original is never changed.

## Implementation

**Public API: `index.ts`** exports `BLOG_ROUTES`, `BlogFacade`, `BlogState`, `provideBlogCarPage`, `provideBlogNav`.

**Car page contribution**: `blog.car-page.ts` (see `core/car-page/FEATURE.md`) — the Jurnal tile/subnav navigates to the global `/main/blog?carId=` route.

**Feature switch:** `BlogController` is `@Feature('journal')`, so series and AI routes are covered too. See `ACCOUNT-CONTEXT.md`.

### Frontend — `history-auto-utility-fe/src/app/features/blog/`

- `blog-list/` list page, `blog-entry-item/` card/row, `blog-entry-view/` reader, `blog-entry-write/` composer.
- `content/journal-content.ts` — **the one Tiptap schema** (`journalExtensions()`), used by editor and reader, plus document helpers. `content/_journal-typography.scss` is the shared story look.
- `components/tiptap-editor/` (editor), `components/journal-article/` (reader; handles photo viewer and internal links), `components/ai-assistant/` (option panel), `components/ai-preview/` (proposal).
- `data/journal-api.service.ts` — series and assistant endpoints (hand-written). `data/journal-draft.store.ts` — localStorage autosave. `data/journal-list-focus.ts` — the composer tells the list which tab to open after a save.
- `state/` — NGXS facade over the generated `BlogService`. The series fields in `auto-gen/api/models/*blog*` are hand-added (`api-backend.yaml` is stale).

**Captions.** `BlogImage.caption` is the source (API: `image_captions`, parallel to `images`; omitted = captions kept). The image node's `title` is a copy the frontend keeps in step (`withDocCaptions`, editor `setCaptions`); captions found only in old documents are adopted when the entry is edited. The AI schema has no caption field.

**Photos in documents.** An image node stores the relative `/uploads/blog/...` path (old entries may hold absolute URLs; both work), `layout: 'full' | 'half'`, and the caption in `title`. It renders as `<figure class="hf-photo hf-photo--full|half">` — classes, not data attributes, because Angular's `innerHTML` sanitizer strips the latter.

**Composer states.** The AI proposal is a state of the composer page, not an overlay: the form is hidden (kept alive) and the shell header's two slots become dismiss / accept. An `app-fullscreen-panel` inside a routed page sits *under* the shell header, so its buttons were unreachable.

**Layout.** One column below 1024px; writing column + 340px tool column above. Desktop-only editor controls are hidden purely by CSS (`.tb-advanced`, `.journal-desktop-only`).

**Autosave.** Key `hau.journal.draft.v1.<userId>.<new-CATEGORY-carId | entry-id>`. Debounced, flushed on leave / `pagehide` / `visibilitychange`; cleared on save or discard. A stored draft newer than the entry and different from it is restored without asking; otherwise it is deleted. Autosave never pauses. The notice closes itself on the next edit. States are compared through `canonicalDoc`, so server and editor spellings of the same story are equal.

**Routing** — `/main/blog`, `/main/blog?carId=X` (locked; `scopedCarId` re-read on every `ionViewWillEnter`), `/main/blog/new?category=&carId=&seriesId=`, `/main/blog/:id`, `/main/blog/:id/edit`. Header `+` at ≥1024px, FAB below (shell FAB unscoped, `.blog-fab` scoped). Bottom nav is hidden on write routes (`MainComponent.isBlogWriteRoute`), on the reader (`isBlogViewRoute`) and on the scoped list.

The store holds one "current entry" shared by cached pages, so the reader and composer filter by their own id; the reader reloads on every enter.

### Backend — `history-auto-utility-be/src/modules/blog/`

- `blog.controller.ts` — entries CRUD, `POST /blog/images`, `GET/POST/PUT/DELETE /blog/series[/:id]`, `GET /blog/ai/quota`, `POST /blog/ai/assist`. Series/AI routes must stay above `:id`.
- `blog.service.ts` — `content` (plain text) and `excerpt` are derived on the server from `content_json` on every save (older rows are derived on read). On update `undefined` keeps a field, `null` clears it; a PERSONAL entry drops all car fields and the series; a series never follows an entry to another car. A single entry carries `series_parts`.
- `blog-series.service.ts`, `blog-access.service.ts` (car and series ownership).
- **Reader actions** (2026-12-30): `data/journal-reader.service.ts` + `JournalApiService`; `POST|DELETE blog/:id/hide` (table `BlogEntryHidden`, DTO `is_hidden`; lists skip hidden entries, by-id still reads them) and `POST blog/:id/copy` (personal scope; photo files are physically copied and URLs rewritten, cleaned up on failure; without car access the copy is PERSONAL with no car or km).
- **Shared trip stories** (2026-12-30): `getEntries`/`getEntry` also return PUBLISHED entries linked by `Trip.journal_entry_id` to a trip the viewer can open (`_sharedWhere`, built on `TripAccessService.accessibleTripWhere`; nothing in business context). Access is computed at read time. Responses carry `is_author` and `author_name`; for a non-author `is_pinned` is false, the series fields are null and `car_id` is null without car access (`car_name` stays). Every write (update, delete, pin, uploads, series) stays owner only. FE hides edit/delete/pin/next part when `is_author` is false; a non-author opening the edit route is redirected to the reader. Spec: `blog-shared-story.spec.ts`.
- `journal-document.util.ts` — pure document logic and the safety guarantees:
  - corrections are applied segment by segment (formatting survives) and a block is **rejected unless it is a minor edit** (`isMinorEdit`: edit distance ≤ 20% ignoring diacritics, case, punctuation). This is what keeps "fix mistakes" from writing content into personal entries.
  - layout and generation can never drop a photo; forgotten ones are appended.
  - generated links are kept only for entry ids that were given to the model.
- `ai/` — `journal-ai.client.ts` (Gemini `GEMINI_MODEL`, photos downscaled to 1024px, max 12, no key = disabled, 55s timeout to stay under proxy defaults), `journal-ai.prompts.ts`, `journal-assist.service.ts`, `journal-quota.service.ts`.
  - Generation is refused server-side unless the entry is VEHICLE with an accessible car and has at least 15 characters of notes/title.
  - History sent to the model: the user's own PUBLISHED entries of that car dated up to the new one — the series (last 15, latest 3 in detail) or else the car's last 3 as background. Plate and VIN are never sent.
  - Quota = successful `journal_generate` rows in `AiUsage` since local midnight / Monday; limits in `AiSettings.journal_generate_daily|weekly` (admin page). One generation at a time per user (in-memory lock).
  - AI usage features: `journal_correct`, `journal_layout`, `journal_generate` (see `ai-usage/FEATURE.md`).
- Prisma: `BlogEntry.series_id`, `BlogSeries` (`user_id`, `car_id`, `title`), `BlogImage`, `BlogTag`. Account export/deletion includes series.

**Cover photo.** One gallery per entry; `cover_image_url` is whichever photo is flagged on save (no `BlogImage.is_default`). Legacy covers are folded into the gallery on first edit.

### Known gaps

- In a shared trip story, links in the text to the author's other entries do not open for other readers.
- App builds released before shared trip stories still show edit/delete to readers; the server rejects them.
- Photos uploaded for an entry that is then discarded stay on disk (no orphan cleanup).
- The autosaved draft is per device; it does not sync.
- No screen to rename or delete a series (the API supports both).
- Images are replaced wholesale on update; order is not preserved as a feature.
- Gemini receives journal text and photos: the privacy policy should say so before release.
- The parallel-generation lock assumes a single backend process.

## Photos in the text (editor and reader)

- Layout (`layout` attribute): `left`/`right` (text runs around the photo from 768px; centred on a phone), `full` (centred), `half`. New photos start on the right. The grip can drop a photo inside a paragraph (cut at the start of that line; rejoined if the photo leaves mid-sentence), and on a wide screen the side of the page where it is dropped picks left/centre/right.
- Size: capped at 320px high on a phone, 420px from 768px up (halves stay 4:3). Tapping a photo opens the app's fullscreen viewer, in both editor and reader.
- Editor only (`components/tiptap-editor/photo-node-view.ts`): an × takes the photo out of the text (it stays in the gallery); a grip moves it between blocks with mouse or finger (pointer events). With a mouse the photo itself can also be dragged.
- Enter in a caption field inserts the photo (as the button does) or, if it is already in the text, confirms the caption; an empty caption does nothing.
- Insert ("Pune în text"): at the cursor, splitting a paragraph after the current word; under a list or quote; at the end if the cursor was never placed in the text.
- Fullscreen shows the photo's caption at the bottom (`PhotoViewerService.open(..., captions)`); a tap on the photo hides it with the rest of the viewer chrome, another tap brings it back.
- **Trip stories**: the Trips feature (`features/trips`, backend `src/modules/trip-story/`) creates DRAFT entries of category VEHICLE / TRIP from an AI-written story (shares `JournalQuotaService`, photos copied into `uploads/blog`); the user then edits and publishes them in the normal editor.
