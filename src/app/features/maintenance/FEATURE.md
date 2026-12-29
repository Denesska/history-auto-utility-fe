# Maintenance

## Functionality

Maintenance covers logging service/repair/fuel history for a car and tracking
when the next service of each kind is due.

### Adding or editing a record

- **Unsaved changes:** closing the form (X button, device/browser Back, or leaving the page)
  after entering or changing anything asks "Discard changes?" with Stay / Discard. If nothing
  was changed the form closes immediately. After a successful save there is no prompt.
- **Car picker:** when the form is opened without a fixed car (the "+" on the
  global History page with the filter on "All cars"), a **Car** dropdown is the
  first card of the form and is required. It offers the active cars you can add
  entries for (cars shared with you as read-only viewer are left out) and starts
  on the car of the trip in progress, else your favorite car, else the first one. Everything that depends on the car
  (fuel vs. electric, "What was changed?" suggestions and checklist, invoice
  scan) follows the chosen car. Opened from a specific car, or with the filter
  set to a car, there is no picker. Editing never shows it.
- A single form covers repairs, scheduled maintenance, improvements, "passion"
  spending, and fuel/charging fill-ups (fuel/charging has its own layout, see
  below). For all other entries the form is organized into cards, in this order:
  1. **Invoice** — the scan (see "Scanning invoices and service reports" below;
     shown only when adding);
  2. **What was done** — title, **"What was changed?"** (see below), and the
     parts used (see below);
  3. **When** — date and mileage;
  4. **Who & cost** — whether you did the work yourself, labor (what the
     workshop charged, kept separately from the parts; starts at 0), the total
     cost with a **currency** picker next to it (RON, EUR, USD or MDL, plus the
     detected one if different; starts in the currency of the country the device is in, RON if unknown; starts at 0), whether it's a reimbursable company expense, and the
     **service** (workshop) field (see below);
  5. **Notes** — a multi-line field for anything else about the work;
  6. **Expense type** (see below);
  7. **Attachments** — photo/document attachments;
  8. **Custom reminder** (see below).
- A cost in any currency other than RON is **converted to RON automatically**
  at the official BNR exchange rate on the record's service date, the same
  way a document's premium is (see the Documents feature) — the record keeps
  the original amount, the RON equivalent, the rate used and the date of that
  rate. Editing a record later only re-converts it if you change the cost,
  the currency or the date. If BNR can't be reached, the record is still
  saved, just without the RON equivalent.
- **"I did it myself"** is a checkbox in the "Who & cost" card. Ticking it sets
  the labor to 0 and disables it, and clears and disables the service field.
  Labor stays visible in every case.
- **Service (workshop) field.** In a business account, it searches your
  organization's list of workshops and you pick one; the list itself is managed
  separately by people with the right permissions, not from this form. In a personal account, you type the workshop's name freely, and
  the suggestions are the workshop names you have used before, newest first. The
  field is optional. The record's detail page shows the name next to "Performed
  by". The invoice scan fills this field in.
- **"What was changed?"** is the only way a record says what work was done. It
  is a compact section with three parts:
  - **Ticked items** show as small chips you can remove.
  - **Suggestions:** when nothing is ticked yet, up to three items that are
    overdue or due soon are offered, each with a coloured dot showing its status.
  - **"+ Add item"** opens a sheet with the full checklist, grouped into
    **Oils & fluids**, **Filters**, **Other** and **Repairs**. Each tracked item
    in the checklist shows a status dot.
    A **Done** button is pinned at the bottom of the sheet, always visible however
    long the list is; it keeps the selection and closes the sheet.
  Tick every item this service actually replaced or serviced — one record can
  tick several (e.g. engine oil and air filter during the same visit). Ticking a
  Plan item restarts its countdown in the Plan from this record's date and
  mileage. Items that aren't tracked yet can be ticked too. This section is
  hidden for fuel/charging entries.
- **Repairs** are seven items: brake pads and discs, battery, lights and bulbs,
  suspension and steering, engine repair, bodywork / paint, and electrical /
  electronics. They have no maintenance interval, so they are recorded in the
  history only: no Plan bar, no reminder, no setting, and they are never
  suggested. Tick them in the Repairs group when a service involved them.
- **Other job…** is a field in "What was changed?" for work that fits none of the
  options. Each job you type is added as a chip. You can add up to 10 such jobs
  per record, each up to 60 characters; repeated jobs are ignored. Like the
  repairs, custom jobs are recorded in the history only. A record whose only
  work is custom jobs counts as a Repair expense (unless the invoice says
  otherwise).
- **Service groups** say which system a record concerns. You don't pick them in the
  form: they follow from the ticked items, and one record can belong to several.
  The groups are Routine service (engine oil, air/cabin/fuel filter, tires), Engine
  (timing belt, engine repair), Transmission (gearbox/differential oil), Brakes
  (brake pads, brake fluid), Suspension & steering (suspension, power steering
  fluid), Cooling & climate (coolant, A/C), Electrical (battery, lights,
  electrical), Body (bodywork), Inspection, Fuel and General (nothing ticked, or
  only "Other job…"). They drive the history icons and filters.
  - A fuel/charging entry ("Alimentare"/"Încărcare") belongs to Fuel and doesn't
    show the "What was changed?" section.
  - Records saved before items existed fall back to their old category.
- **Title from the ticked items.** While the title is empty, or still the one the form
  suggested, it follows the ticked items ("Engine oil, Air filter") and can be edited
  freely; once you type your own title it is left alone.
- **Summary under the chips:** "Counts under: …" (the groups the record will appear in)
  and "Restarts in Plan: …" (the ticked items that are tracked in the Plan).
- **Short checklist.** The "Add item" sheet first shows only the items tracked in the
  Plan, the ones used on earlier records of this car and the ticked ones, grouped by
  service group, with a search box that looks through every item and a "Show all
  items" button for the rest.
- **Expense type** is the next-to-last section of the form, with the hint "Used to group
  costs in reports — pre-filled for you". Its choices are Maintenance, Repair,
  Improvement and Passion; fuel is not offered here. Until you change it
  yourself, it is filled in automatically, in this order:
  - the type the invoice scan finds;
  - otherwise "Repair", if only repair work is ticked (repairs and custom jobs);
  - otherwise "Maintenance", if any item is ticked.
  Once you pick a type yourself, it is no longer changed automatically. Editing
  an existing record keeps its type.
- Fuel/charging entries are started from their own action, keep their own
  simplified layout, and show no expense-type picker: no title/category/
  parts, just quantity (liters or kWh), cost, date and mileage — with an
  option to snap a photo of the pump display, a printed receipt, or the
  odometer (camera or gallery), which fills in the fields automatically — including the currency,
  when the photo shows one. If a receipt includes non-fuel items (car wash,
  shop purchases), you're warned to double-check the cost. A hybrid/plug-in
  car gets a small switch to say whether this fill-up was fuel or a charge.
- **Parts used** are typed in freely (name, part code, quantity, price) — there's
  no parts catalog to pick from. Each part has its own price and currency; the
  currency defaults to the entry's currency. Scanned parts take the invoice's
  currency.
  - Tap a part to edit its name, code, quantity, price or currency, or to remove it.
  - Adding, editing or removing a priced part changes the total cost when no manual
    parts total is set; a part in another currency is converted at the BNR rate of
    the service date (left out if no rate is available).
  - The parts total is a short line right under the parts list in "What was
    done", e.g. "Parts: 350 RON". It is always one amount in the entry's currency;
    if some parts are in another currency it reads "Parts: ≈ 1,234 MDL" with a note
    that they were converted at the BNR rate (or a warning if a rate is missing).
  - A pencil button next to the line opens a small sheet with Amount (in the
    entry's currency) and Save, to set the parts total by hand. While a manual
    total exists the line shows it, marked "(edited)", and the parts no longer show
    their individual prices (the price field in a part's sheet still shows the old
    price with a "may not be exact" hint). "Reset to automatic" brings back the
    calculated sum and the prices. A new invoice scan never overwrites a manual total.
  - Part currencies are limited to RON, EUR, USD and MDL.
  - Labor has no currency of its own: it is always in the entry's total-cost currency.
- A record can carry photos/documents as attachments. Everywhere a photo can be
  added (pump/receipt photo, odometer photo, invoices, attachments) there are
  always two options: take a photo with the camera, or pick from the gallery/
  files. On a computer, which has no camera, this collapses to a single "choose
  file" action.
- **Custom reminder** is an optional switch at the end of the form. Turning it
  on asks for a **title** and a **date** (e.g. "Inspection deadline"); both are
  required while it is on. Turning it off clears both.
- The form opens as a full-screen panel over whatever screen you were on. Its
  top bar holds both of its actions as round icon buttons — **close** on the
  left, **save** on the right (which turns into a spinner while saving) — and
  nothing else; there's no save button at the bottom of the form. The "new
  part" sheet nested inside it works the same way.
- Required fields (car when shown, title, date, cost, reminder title while the reminder is on) carry a red
  asterisk next to their label. Tapping Save with a required or invalid field highlights each one in red with a
  message under it (e.g. "This field is required"), scrolls to the first and puts the cursor in it; nothing is saved
  until everything is valid. Every field in the form (including the "new part" and "parts total" sheets) uses the
  same box look as all other forms in the app.
- A record you add or edit shows up immediately everywhere it matters — the
  history list, the Plan page's progress bars, and the car's own "upcoming
  deadlines" widget — with no manual refresh needed.

### Scanning invoices and service reports

- When you add a new entry (not a fuel/charging one), the form has an invoice
  area where you can attach (by camera, gallery or file) up to 3 photos or PDFs — for example the parts
  invoice from the shop and the work report from the service. Tap **Analyze
  documents** and the app reads all of them together and fills in the form:
  - a short title and a 1–2 sentence description of the work done (kept in the
    notes field), written in the language the app is currently set to. Part
    names stay as they are written on the invoice;
  - the expense type (see above), and the suggested category (used on save when
    nothing is ticked);
  - the **"What was changed?"** items it finds on the documents, pre-ticked,
    repairs included (Romanian service terms are understood; brake pads or discs
    are not read as brake fluid, and a seasonal tyre swap is not read as new
    tyres);
  - up to 5 **custom jobs** for work that fits none of the options, added as
    custom chips (see "Other job…" above);
  - the date, the mileage (only if that field is still empty), the currency, and
    whether the work was done yourself (DIY);
  - the workshop, in the service field: in a business account, the matching
    supplier from your directory when one already exists; in a personal account,
    the workshop's name as written on the invoice;
  - every part, with its quantity and price;
  - the labor cost, and the total cost.
- Amounts are taken as they include VAT, i.e. what was actually paid. A part
  listed on both the shop invoice and the service report is counted once, and
  the same document uploaded twice is counted once. Labor and discounts are kept
  as separate figures, and the total is parts plus labor minus discounts.
- If that computed total differs from the totals printed on the documents, a
  warning asks you to check it. Nothing is adjusted silently. Documents in
  different currencies are converted to RON at the BNR exchange rate of each
  document's own date, and a warning tells you so.
- The scan also warns you when a document can't be read, when some parts have
  no price, or when the VAT situation is unclear.
- You can change the files and analyze again. Parts from the earlier scan are
  replaced; parts you added by hand are kept. Analyze never overwrites a value
  you typed yourself: a field is filled only if it is still empty, or it was
  filled by an earlier scan, or it holds a default (date, currency, DIY).
  Everything the scan fills in stays editable until you save.
- When you save, the original invoice files are kept under **Invoices & service
  reports**, separate from your process photos. You can download them later
  from the entry's detail page.
- When you edit an existing entry, you can add invoices, remove them and
  download them. Scanning is offered only when adding a new entry.
- Scans count toward your AI usage limits.

### Importing charges from MyBMW

- For an electric or plug-in hybrid car, the charging form (adding a fuel-up/charge, in electric mode)
  has an **Import from MyBMW** button. Import always targets the car the form is for.
- Pick the `.xlsx` file exported from the MyBMW app. The app reads it and shows a preview; nothing is
  saved yet. An unreadable file, a file with no charging sessions or a too-large file show a clear message.
- If the file's VIN doesn't match the car's, a warning says so (file ends in "…1160", this car in "…XXXX")
  with **Import anyway** / **Cancel**. It is only a warning; if you insist you are not asked again.
- The preview lists one row per session: date/time, location, kWh, cost, mileage and battery level
  start to end. All rows are ticked except those already imported, which are marked "Already imported"
  and can't be ticked. Sessions that charged nothing (a plug-in without charging) are left out of the list, with a note saying how many were skipped. Rows missing kWh and/or cost in the file are flagged.
- If any ticked row has missing values you choose: **Estimate** (preselected) or **Leave them empty**.
  The estimates are shown next to the choice (battery level change x battery capacity = kWh, x tariff = cost).
  If the car's battery capacity is unknown you can type it and the estimates are recalculated.
- After importing, a message says "N charges imported (M already existed)" and the history refreshes.
  Each imported record is titled "Charging" (the location labels from the MyBMW app, like "Home" or
  "Work", are ignored); the list shows the charging address instead, and the record's note starts with
  the address, then battery levels, duration, tariff and unplug time. One switch in the preview, "All
  charges are company expenses" (off by default), marks every imported record as a company expense.
- **Charging losses.** When the car has its battery capacity set and the file has battery levels, the preview
  shows per charge how much energy was lost (energy from the wall minus energy that reached the battery) and a
  total/average over the ticked rows; without the capacity a hint asks you to set it on the car. On a charging
  record's page: "Into the battery: ~X kWh" and "Charging losses: ~Y kWh (Z%)". Shown only from real (not
  estimated) energy; otherwise nothing is shown.
- In History and on the record page, estimated kWh/cost carry a small "estimated" badge; values missing in
  the file show "—" with a "missing" hint instead of 0. Imported records show "Imported from MyBMW".
- **Export directly from MyBMW: share -> HAU.** In the MyBMW app, export "Istoric încărcare" and choose
  HAU in the share sheet (Android "Partajează", iOS share sheet / "Open in"). HAU opens on a short screen
  that reads the file and shows what it contains (number of sessions, period, the car named in the file).
  If exactly one of your electric/plug-in hybrid cars matches the file's VIN it is preselected; with only
  one such car it is preselected too; otherwise you pick the car from a list (VIN ending shown). **Continue**
  opens the normal import preview for that car (the VIN warning still applies if you picked a car that doesn't
  match), and after importing you land on that car's History. If the account has no electric or plug-in hybrid
  car, a message says so (in a business session it suggests switching to the personal account). If you are
  not logged in yet, you log in first and the import continues afterwards. Works from both account types.

### Viewing a single record

Opening a record from the history list shows all of its details, including a
"What was changed" card listing every ticked job (and custom job) with its service
group, with the
cost shown in whatever currency it was entered in (e.g. "50 EUR") and, for a
non-RON cost, the RON equivalent and the rate used underneath (e.g.
"≈ 267.51 RON · BNR rate: 1 EUR = 5.3501 RON (7 Oct 2026)"), the same way a
document's premium does. The top bar carries **edit** and **delete** as round
icon buttons, next to the back button; edit re-opens the same full-screen
form over it, and delete asks for confirmation before returning to the
history list. The detail page also shows the notes, the labor cost (when there
is one), and an **Invoices & service reports** section listing the saved invoice
files, each downloadable.

### History (Istoric)

- With more than one car, the car picker's first option is "All cars", which lists the records
  of every car together (the mileage card is hidden then, and each row shows its car's name in a small muted label). It is the default when History is
  opened without a specific car (e.g. from an "All cars" bottom-bar slot). Adding a record while
  "All cars" is selected opens the form with the first car preselected; the car can be changed
  in the form.

- Lists every record for a car (or across all your cars, from the general
  Maintenance tab), grouped by year, filterable by service group, with running
  totals. Each row shows its cost in its own currency; year/period totals and
  running totals are always in RON (see "Currency conversion" below).
- Each row is titled with what was changed (ticked items and custom jobs, e.g.
  "Electrical / electronics"); a record with nothing ticked shows its group name.
  After the DIY/Service chip, a record that spans more than one group shows one small
  icon per group.
- **Refuel and charging rollups.** Fuel and charging entries (including those imported from MyBMW) are not listed one by one in All and History: each car's entries of one calendar month fold into a single collapsed card placed at that month's position in the timeline. The card shows an icon (a lightning bolt for charging, a fuel pump otherwise), "Charging · <month>" or "Refueling · <month>", the number of sessions, the total cost, total kWh or litres when entries carry them, the km driven in that month (highest minus lowest reading) and an "Imported from MyBMW" note when any entry came from the import. Tapping the card expands compact rows (date, km, amount, kWh or litres, an import icon for imported rows); tapping a row opens the usual edit form, and a small trash icon on the row deletes it. A month with one entry still uses the card. The Upcoming tab and the reminders list keep plain rows.
- **Consumption per refill.** Each refill is compared with the previous refill of the same car and kind (charging or fuel): the expanded month rows show the km since then ("+41 km") and a consumption written "~27.4 kWh/100km". That figure is a rolling average ending at the row, not the single refill: partial charges and battery state of charge make one refill's kWh divided by its km meaningless (readings like 8, 45, 90 side by side). It adds up km and amounts of the previous valid rows until about 150 km (charging) or 400 km (fuel) are covered; a tooltip says so. If that much isn't available it uses what there is from 50 km up, otherwise nothing. A jump of more than 500 km (charging) or 1500 km (fuel) is treated as missing entries in between: that row still shows its km but no consumption, the rolling window never crosses it, and it is left out of every total. The month card shows the km driven (highest minus lowest odometer reading of that month, needs two readings) and the consumption: the month's amounts except the chronologically first charge (it covered driving before the month's first reading), divided by that km, after removing in-month gap rows (their km and amount) and rows without an amount; shown only when at least 50 km and plausible (electric 5-40 kWh/100 km, fuel 2-30 L/100 km). An electric car's "Energy this month" card adds a line such as "Avg 16.2 kWh · 12 RON /100 km" over the whole history; rows with missing data are skipped, not fatal. On narrow screens each row uses two lines (date and cost, then odometer, km, amount, consumption).
- **Charging losses.** For charging entries where the server could compute it (imported SoC plus the car's battery capacity), each row shows the loss, e.g. "−1.8 kWh (12%)" (energy from the charger that never reached the battery, with a tooltip), and the month card shows "Loss 31.2 kWh · 11%" summed over the rows that have a value. When SoC data exists but the car has no battery capacity, the card shows a subtle hint to set it.
- **Refueling chip is a toggle.** Unlike the other category chips (single-select filters), the "Refueling" chip shows or hides all refuel/charging cards. It is on by default and the choice is remembered per car on this device (separately for "All cars"). To see only refuel entries use the "Fuel" group in the side panel.
- **Year totals are split.** Year headers read like "3 maintenance · 1,125 RON · Energy 360 RON": the maintenance count and total exclude fuel/charging, which is shown as "Energy" (omitted when zero).
- **Electric cars.** Fuel entries of an electric car read "Charging" with a lightning icon, and the stats card "Last oil change" is replaced by "Energy this month" (charging cost of the current month). Refuel rows carry the "Refueling" category tag instead of the yellow "Service" tag.
- In the History tab, records are grouped by year in an accordion: each year header (with its record count and total) can be tapped to expand/collapse, only one year is open at a time (the newest by default; opening another closes the current one; tapping the open year collapses everything). While a group filter is on, every year with matching records is open (the user can still collapse any); without a filter the newest year opens, and if the open year disappears the newest remaining one opens. Implemented with the `openYear` signal / `expandedYear()` in `maintenance.component.ts`.
- **Several groups at once:** a plain tap on a group filters by it alone (tap again to clear). To pick several, tick the small checkbox in the icon's corner (always visible once multi-selecting, shown on hover for mouse users), Ctrl/Cmd/Shift-click, or long-press on touch screens; after that, taps add/remove groups. A record shows if it belongs to any selected group. A "Clear (n)" button resets. Implementation: `filterGroups` set, `multiSelect`, `onGroupClick` / `onGroupPointerDown` (450 ms, touch/pen only) / `toggleGroupMulti` in `maintenance.component.ts`.
- The group filter on the side lists only the groups that have at least one record for
  the shown car(s), each with its count as a badge on the icon, ordered from most to fewest records, and is hidden when there is a single group. If
  the last record of the selected group is deleted, the filter clears itself.
- The "last oil change" figure in history is based only on records that ticked
  Engine oil.

**Duplicate records.** When the car is shared and someone else already logged the same purchase (same car, day, type, amount within 1%, no contradicting detail), saving a new record does not create a second one: with a clear match it is merged into the existing record (missing details such as odometer or litres are filled in, notes are appended) and the app tells you who had already added it; with a weak match the app asks whether to merge or keep both. A look-alike from yourself is never merged, only asked about. Fuel entries also match refuels added from a trip. Details: the Trips FEATURE.md ("Duplicate entries").

### Plan

The Plan tracks concrete items rather than broad categories. The items are:

- **Engine oil and oil filter** — always changed together, one item.
- **Air filter**, **cabin filter**, **fuel filter**.
- **Gearbox oil**, **differential / transfer oil**.
- **Brake fluid**, **coolant**, **power-steering fluid**, **A/C service**.
- **Tyres** — tracked by age, six years from fitting.
- **ITP** — the periodic technical inspection.
- **Timing belt kit** (belt, tensioner and usually the water pump) — every
  100,000 km or 5 years, not for electric cars. Some engines have a timing chain
  instead; the item's hint says to ignore it in that case (turn it off in the
  Plan settings).

Repairs (brake pads and discs, battery, lights and bulbs, suspension and
steering, engine repair, bodywork / paint, electrical / electronics) are not Plan
items. They are recorded in the history only (see "What was changed?" above).

An oil change resets only the engine oil and oil filter. The other filters are
separate items and are not reset by an oil change.

Which items apply depends on the car:

- **Electric cars** have no engine oil, air filter or fuel filter, and gearbox
  oil is off by default.
- **Fuel filter** is on by default only for **diesel** cars, measured every 2
  oil changes (or 24 months, whichever comes first). For **petrol** cars it is
  off by default and, when switched on, is due at 60,000 km or 60 months.
- **Gearbox oil** is due every 80,000 km for manual and every 60,000 km for
  automatic cars, or every 60 months.
- **Differential oil** applies only to rear-wheel and four-wheel-drive (4x4)
  cars.
- **Power steering** and **A/C** are off by default.

Engine oil is due every 12 months in every case, and the distance depends on
the oil viscosity chosen for the car (on the car form, or in Plan settings):

| Oil viscosity | Due every |
|---|---|
| 0W-16, 0W-20, 0W-30, 5W-20 | 15,000 km |
| 0W-40, 5W-30, 5W-40 | 12,000 km |
| 10W-40, 10W-60, 15W-40, 20W-50 | 8,000 km |
| Unknown / not set | 10,000 km |

The other default intervals are: air filter 30,000 km or 24 months; cabin
filter 15,000 km or 12 months; coolant 100,000 km or 60 months; brake fluid 24
months; A/C service 24 months; ITP 12 months.

- The **car form** has two new optional fields: **Drivetrain** (front-wheel,
  rear-wheel or 4x4) and **Engine oil viscosity**. The drivetrain decides
  whether differential oil applies; the viscosity sets the engine oil distance.
- Each tracked item on the Plan page shows a short hint of what it is, when it
  was last done (date and mileage), what remains (kilometres, a date, or "N of
  M oil changes" for items measured in oil changes), and a status. A tracked
  item with no record logged yet shows as "not tracked" until you log one.
- **Mark as done** on an item opens the add form with that item already ticked
  in "What was changed?", so the record you save restarts that item's
  countdown.
- A usage profile (Normal / Intensive / Occasional) scales the kilometre
  intervals of every item up or down to match how hard the car is actually
  driven. Month and oil-change intervals are not scaled.
- **Plan settings** lists only the items that apply to the car. Items you are
  not tracking sit in a separate "Not tracked" section, from where you can
  switch them on. For each item you can change its kilometre interval, its
  month interval and, for items measured in oil changes (fuel filter on the
  oil-change basis, for example), the number of oil changes. You can also set
  the engine oil viscosity here. Custom interval changes apply only inside a
  named custom profile you create — the built-in profiles keep their default
  intervals.
- The Plan also drives reminders. Every morning the app notifies you (in-app, push, email) when a tracked item
  is about to be due, becomes due, or stays overdue, and on the custom reminder dates you set on records (see
  "Maintenance reminders" in the maintenance-reminders feature notes). Items that measure
  by oil changes warn "at the next oil change". Switchable in Settings.
  Reminder notifications and emails for a custom reminder use its title.
- **Custom reminders** appear on the Plan page in their own "Custom reminders"
  section, shown only when there is at least one. It has one bar per entry that
  has a reminder date:
  - the label is the reminder's title (or, if it has none, the entry's
    description or category);
  - the progress runs from the entry's date to the reminder date;
  - the status is OK, due soon (within 14 days) or overdue, with a "Custom"
    badge;
  - tapping a bar opens that entry.
  An overdue reminder stays until its date is cleared or changed on the entry.
  Custom reminders have no "Mark as done".
- The car's own hub page shows a condensed version of the same information
  as an "upcoming deadlines" widget, alongside document deadlines (insurance,
  inspection, etc.), and lets you manually reorder or dismiss individual
  items.
- If you enter a last oil change (date and/or mileage) when adding a car
  (Garaj → Adaugă vehicul), or later when editing the car's details, an "Oil
  change" entry is added to History automatically. The engine oil item in the
  Plan starts counting down from it right away, without a page reload, so you
  don't need to log a first oil-change record yourself. If only the mileage is
  given, the entry is dated the day it was entered. When editing, a new entry is
  added only if the oil change you entered is newer than the car's latest one;
  nothing is duplicated.

Adding a new record that looks like an expense already recorded (same amount/day, by you or someone else, possibly from a trip) asks before saving: add anyway / keep separate / merge. Merging keeps the existing entry and shows a "the expense already existed" toast. Editing is not checked.

## Implementation

**Duplicate merge (backend, 2026-12-15).** `MaintenanceRecordService.createMaintenanceRecord` first asks `ExpenseDuplicateService.findForCar` (module `trip`) for another user's record of the same car/type/day/amount; SURE = merge (`updateMaintenanceRecord` with only-if-empty fields, response is the existing record + `merged_with`), UNSURE or own look-alike = 409 `POSSIBLE_DUPLICATE`. The create DTO takes `duplicate_resolution` / `merge_into`; `MaintenanceRecord.created_by_user_id` records the author. The frontend uploads photos against `getLastSavedId()` after create, so they attach to the returned (merged) record automatically - the facade must read the returned record's id (it does). The trip flow creates its mirror record with `skipDuplicateCheck`. Full rules: `features/trips/FEATURE.md`.

**Photo/file inputs.** All four photo-adding spots in `add-maintenance-panel` and the add tile in `invoice-scan` use the shared `<app-image-source-picker>` (`shared/component/image-source-picker/`) — no hand-rolled `<input type="file">` is left in the feature. Fuel receipt/pump and odometer: `variant="split"` (`fullWidth`, `[busy]` bound to `receiptScan`/`odometerScan` status scanning|retrying), handlers `onReceiptFilesSelected`/`onOdometerFilesSelected` take the first file of the `ImageSourceSelection` and feed the unchanged `resize` -> `_scanPhoto` path; the done/scanning/failed status (thumbnail, hint, error) is a separate `.amp-capture-status` line under the picker, and the two pickers are stacked (one column) so the labels fit. Invoices (edit mode), attachments and the scan area: `variant="split"` (`fullWidth`), `[multiple]="true"`, `cameraAccept="image/*"`, `galleryAccept` = jpeg/png/webp/pdf (scan: `image/*,application/pdf`); `onInvoiceFilesSelected`/`onFilesSelected` take `event.files`. Same split look as everywhere; no host CSS constrains it.

**MyBMW charging import.** Frontend: `bmw-import/bmw-charging-import-panel.component.*` (full-screen panel, reparents itself to `<body>` like `add-maintenance-panel`; steps pick -> vin -> preview -> estimate, signals for state) and `bmw-import/bmw-charging-import.service.ts` (hand-written types + `preview`/`commit` HttpClient calls, `api-backend.yaml`/generated client untouched). Entry point: button in the ELECTRIC layout of `add-maintenance-panel` (`canImportBmw`: not editing, energy mode ELECTRIC, car fuel_type ELECTRIC or PLUGIN_HYBRID); on success the panel refreshes the car's records (`refreshCarRecords`) and emits `submitted`, closing the add form. No generic file-upload component exists in `shared/`, so the .xlsx pick uses a labelled `<input type="file">` inside the panel (not a photo, so `<app-image-source-picker>` does not apply). Endpoints: `POST /maintenance-record/import/bmw-charging/preview` (multipart `file`, `car_id`, optional `battery_capacity_kwh`) and `.../commit` (JSON). Commit mapping per row: estimate chosen and estimate present -> value + field in `estimated_fields`; otherwise null + field in `missing_fields`. Record DTO gained `estimated_fields`, `missing_fields`, `import_source` (hand-edited in `auto-gen/api/models/maintenance-record-dto.ts`); list row (`maintenance.component.html`) and `record-detail` render the badges / "—" / source line. Keys: `maintenance.bmwImport.*`, `maintenance.imported.*`. Losses: record DTO fields `soc_start`/`soc_end` (0..1), `battery_energy_kwh`, `charging_loss_kwh`, `charging_loss_pct`; preview has `car_battery_capacity_kwh` (car's usable capacity, needed for losses) and per-row loss fields; preview `battery_capacity_kwh` is the estimation basis (kWh from the wall per 100%), labelled as car-sourced when it equals `car_battery_capacity_kwh`, else file-derived; commit rows send `soc_start`/`soc_end`; preview SoC values are 0..1 and shown as whole percent. The history list row shows no loss chip (would clutter it). Decisions: estimates are always explicitly marked; a VIN mismatch is a warning only; description = fixed translated "Charging" (MyBMW location label ignored; address shown in the preview and first in the notes); one top-level `is_company_expense` toggle for the whole import; notes are translated, null lines omitted. The list row shows kWh only for estimated/missing values (the row doesn't show kWh otherwise).

**Share into the app (MyBMW export).** Native: Android `AndroidManifest.xml` has an extra `ACTION_SEND` intent-filter for `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` and `application/vnd.ms-excel` plus the generic `application/octet-stream` and `application/zip` in case MyBMW shares with one (deliberately NOT `*/*`); `handleSharedFileIntent` accepts the same four types. `MainActivity.handleSharedFileIntent` (cold start in `onCreate` when `savedInstanceState == null`, warm start in `onNewIntent`; the text/plain Maps path is untouched) calls `SharedFilePlugin.ingest`, a local `@CapacitorPlugin(name = "SharedFile")` registered in `MainActivity` before `super.onCreate`: copies the content URI into `cacheDir/shared/<display name>` (5 MB guard) and validates it (name ends .xlsx/.xls, or first bytes are ZIP `PK\x03\x04` / OLE `D0CF11E0`; otherwise rejected), exposes `getPendingFile()` -> `{}` | `{name, tooLarge}` | `{name, invalid}` | `{name, mimeType, base64}` (clears it once consumed) and fires a retained `sharedFile` event on warm start. iOS: `Info.plist` `CFBundleDocumentTypes` (xlsx/xls UTIs, `LSHandlerRank` Alternate) + `LSSupportsOpeningDocumentsInPlace` false; `SceneDelegate` (scene based, so not AppDelegate `open:`) feeds file URLs from `connectionOptions.urlContexts` (cold) and `openURLContexts` (warm) into `SharedFileStore` (copies to tmp, 5 MB guard); `SharedFilePlugin.swift` exposes the identical JS API; `MainViewController` (new, used by `SceneDelegate` instead of `CAPBridgeViewController`) registers it in `capacitorDidLoad`. Web: `core/share/shared-file.service.ts` (`init()` from `AppComponent`, native only) pulls on start, on resume (`appStateChange`) and on the `sharedFile` event, builds a `File`, stores it in the `pending` signal and navigates to `/main/maintenance/import-bmw`; if the auth guard bounces to login it waits for `isLoggedIn$` and the landing on `/main`, then navigates (the login flow itself ignores `returnUrl`). That route (`MAINTENANCE_ROUTES.importBmw`, scope both + feature `maintenance`) renders `bmw-import/bmw-share-import.component.*` (a routed page: title and close go through `HeaderActionsService`, not `<app-fullscreen-panel>`, whose navbar would sit under the shell header): calls `BmwChargingImportService.identify` (`POST .../import/bmw-charging/identify`, multipart `file`; returns file VIN suffix/car label/period/row count and the context-filtered electric/PHEV cars with `matches_vin`), preselects per the rules above, uses `<app-dropdown>` when more than one car, and on Continue mounts `<app-bmw-charging-import-panel [initialFile]>` (new optional input: skips the pick step and runs the preview in `ngOnInit`; `car` input is now `Pick<CarDto,'id'|'make'|'model'>`). On `imported` it refreshes that car's records (`MaintenanceFacade.refreshCarRecords`, History reads the already loaded ones) and navigates to `/main/cars/details/:id/istoric`. Keys: `maintenance.bmwImport.share.*`. Limitations: needs a new Android APK / iOS build (a local plugin; invisible on the dev web build); only the two spreadsheet MIME types are registered on Android; files over 5 MB or not looking like a spreadsheet are rejected natively (same check in Swift) and the share screen shows the translated error (`share.invalidFile` / `BMW_IMPORT_FILE_TOO_LARGE`) with a Close button, no import; a zip that passes the check but is not a BMW export is rejected by `identify` (`BMW_IMPORT_INVALID_FILE` / `NO_ROWS`, shown on the same screen); on Android any app sharing a zip/octet-stream will list HAU in the share sheet; the iOS Swift files must be added to the Xcode target by hand (see `ios/IOS-HANDOFF.md`).

#### Backend (import endpoints)

- Module `history-auto-utility-be/src/modules/maintenance-record/`: parser `import/bmw-charging.parser.ts` (+ spec; real-sample test via `BMW_SAMPLE=<path> npx jest src/modules/maintenance-record/import`), DTOs `dto/bmw-charging-import.dto.ts`, service `previewBmwCharging`/`commitBmwCharging`, controller routes declared before `:id`; access via `carAccess.assertHasAccess` (personal/business scope inherited).
- Parser maps columns by position A..N, not header text (the export language follows the phone). exceljs can't open the real MyBMW file (`x:`-prefixed namespace, BOM, inline strings), so a fallback strips BOM/prefixes via jszip and retries. Times are read as Europe/Bucharest. Tolerates comma/dot decimals, "~", "--" = null, 12h/24h.
- Schema: `MaintenanceRecord.estimated_fields String[]`, `missing_fields String[]`, `import_source String?` ("MYBMW").
- Errors: 400 `{statusCode, code, message}`, codes `BMW_IMPORT_INVALID_FILE` / `NO_ROWS` / `FILE_TOO_LARGE` (2 MB, checked in the handler).
- Commit: max 500 rows, single transaction, ALIMENTARE + category COMBUSTIBIL, BNR conversion via `convertCost`, a null cost is stored as 0 with "cost" in `missing_fields`, `actual_mileage` synced to the max imported mileage. Duplicates are re-checked (also within the batch).
- Estimation: capacity = median kWh/delta-SoC over rows with energy and delta-SoC >= 0.2 (client override `battery_capacity_kwh`); energy = round1(delta-SoC x capacity); cost = round2(energy x tariff), tariff = the row's or the median cost/kWh.
- Duplicate rule: same car, ALIMENTARE with `energy_kwh` set or `import_source` MYBMW, `service_date` within +-2 min of the plug-in, mileage equal or either null.
- Consumption: `_computeEnergyConsumption` returns no value for a link that includes a record with "energy_kwh" in `missing_fields`.
- Sessions that charged nothing (0 kWh / 0 min, nothing missing) are dropped by the backend from the preview and counted in `ignored_no_energy`; the frontend shows a muted "N charges with no energy were skipped" line.

**Known limitations:** `auto-gen/api/models/maintenance-record-dto.ts` was hand-edited (`api-backend.yaml` is stale), so regenerating the client drops the 3 new fields. A plug-in hybrid must switch the form to Electric to see the import button.

**Car picker (add-maintenance-panel).** `showCarPicker` = add mode and `selectedCarId == null` (all-cars page passes null; `maintenance-form` route with no `?carId=` too). Options (`editableCarOptions`) come from the `cars` input minus SOLD and minus VIEWER-role shared cars (`BootstrapFacade.sharedCars$`); default = `NavigationPreferencesService.defaultAddCarId()` (ongoing trip's car, else favourite), else `favoriteCarId()`, else first, editable only (`pickAddCarId`). It is bound to the existing `car_id` form control, so everything car-dependent is reactive off it: `selectedCar`/`isElectricCar`/`isHybridCar` getters, the `car_id` valueChanges handler (energyMode), `planChips`/`appliedPlanItems` (use `_selectedCar`, cache key includes car id), and `<app-invoice-scan [carId]>`. `_syncPickerCar()` re-defaults when `cars`/viewer set arrive after init and re-snapshots the unsaved-changes baseline if untouched; `car_id` is part of `_stateSignature` (form raw value), so only a user change counts.

**Public API: `index.ts`** exports `MAINTENANCE_ROUTES`, `SERVICE_TYPE_CONFIG`/`serviceTypeConfig`, `CarMaintenanceSettingsService`, `CarMaintenanceProfilesService`, `MaintenanceFacade`, `MaintenanceState` and `provideMaintenanceCarPage` — consumed by `cars/` (route paths; `car-wishlist-panel.component.ts` also still imports `SERVICE_TYPE_CONFIG`/`serviceTypeConfig` for a wish's service-type label/icon, a separate, benign static-config coupling the 3d-2 data-decoupling refactor below didn't touch), `reports/` (service-type config) and the shell (facade/state, and the car-page contribution). The route array and lazy-loaded pages are not exported.

**Car page contribution**: `maintenance.car-page.ts` (`provideMaintenanceCarPage()`, see `core/car-page/FEATURE.md`) contributes the Istoric and Plan hub tiles/subnav entries, the add-maintenance and add-fuel-entry "add" actions, and a `CarDeadlineSource` (`id: 'maintenance'`) for the car hub's "Stare & scadențe" card. Istoric's live count and the deadline source both read `BootstrapFacade.maintenance$` (keyed by car id, already loaded at bootstrap for every accessible car) instead of `cars/`'s own state — `CarDetailsFacade.maintenanceRecords$` (and `carDocuments$`, documents' equivalent) was removed from `cars/` entirely in the 3d-2 refactor, so `cars-details.component.ts` no longer loads or even knows the shape of either feature's data. The deadline source's `buildMaintenanceDeadlineItems()` (`maintenance-deadline-items.util.ts`) is the maintenance half of the old combined `shared/utils/deadline-items.util.ts#buildDeadlineItems`; its `dismiss()` turns an item's `tracked` setting off (auto-creating a default profile on first dismiss, same as the Plan settings panel) via `CarMaintenanceProfilesService`/`CarMaintenanceSettingsService`, which this component used to do itself. Istoric (and its record detail) and Plan used to be routes inside `cars/cars.routes.ts`; they now live in `maintenance.car-tab.routes.ts`, mounted by the shell at the same path prefix `cars/cars.routes.ts` mounts at (`features/main/main.routes.ts`) — same components (`MaintenanceComponent`, `MaintenanceRecordDetailComponent`, `MaintenancePlanComponent`), just owned and routed from here instead.

**Feature switch:** the backend's `MaintenanceRecordController`, `CarMaintenanceSettingsController` and `CarMaintenanceProfilesController` are all tagged `@Feature('maintenance')` — a business organization with that key off gets 403 `FEATURE_DISABLED` on every maintenance endpoint, and bootstrap (`GET /app-data/initial`) returns `maintenance: {}`, `carMaintenanceSettings: {}` and `maintenanceProfiles: {}` without querying. `POST /document/extract` (used by the fuel/charging/odometer photo-scan flows here) stays reachable regardless via `@NoFeature()` on the document module's side. See `ACCOUNT-CONTEXT.md`, "Feature switches".

> **Known bug (found 2026-09-25): the Plan page's "Setări mentenanță" panel is
> unusable as an overlay.** It uses `<app-fullscreen-panel>` without escaping
> the routed page's `.ion-page` stacking context (`contain: layout` caps every
> descendant's z-index), so the shell header paints over the panel's own navbar
> — the panel's close button is hidden underneath, and the visible header is
> still "Plan de întreținere" with a back button that leaves the page instead
> of closing the panel. `add-maintenance-panel` avoids this by reparenting its
> host to `<body>` (see the comment in its `ngOnInit`); this panel does not.
> Either give it the same reparenting, or move that escape into
> `<app-fullscreen-panel>` itself so every user of the wrapper gets it — the
> wrapper's own SCSS comment already claims it handles this, and it doesn't.

**Plan model and catalog.** The Plan items are the Prisma enum `PlanItemKey` (ENGINE_OIL, AIR_FILTER, CABIN_FILTER, FUEL_FILTER, GEARBOX_OIL, DIFFERENTIAL_OIL, BRAKE_FLUID, COOLANT, POWER_STEERING_FLUID, AC_SERVICE, TIRES, INSPECTION, TIMING_BELT), plus the work items BRAKE_PARTS, BATTERY, LIGHTS, SUSPENSION, ENGINE_REPAIR, BODYWORK and ELECTRICAL; the enum and its TS mirror on the frontend both include them. `WORK_ITEM_KEYS` (the seven work items) is exported from both catalogs below. `getPlanItemDefinitions` and `PLAN_ITEM_KEYS` never include work items, so Plan bars, settings, reminders and deadlines ignore them. Their definitions live in two identical catalogs that must be changed together: BE `history-auto-utility-be/src/modules/maintenance-record/plan-item.catalog.ts` and FE `src/app/shared/config/plan-item.catalog.ts`. The catalog provides:
- `OIL_VISCOSITIES` (the eleven allowed values) and `engineOilKmFor(viscosity)` — 15,000 / 12,000 / 8,000 km by the table above, 10,000 km for null or unknown.
- `getPlanItemDefinitions(car: {fuel_type, transmission, drivetrain, engine_oil_viscosity})` — returns, per applicable item, `{ key, km, months, oilChanges, trackedByDefault }`. Items that don't apply to the car are omitted entirely. Rules:

| Item | Applies when | km | months | oil changes | On by default |
|---|---|---|---|---|---|
| ENGINE_OIL | not electric | `engineOilKmFor(viscosity)` | 12 | – | yes |
| AIR_FILTER | not electric | 30,000 | 24 | – | yes |
| CABIN_FILTER | always | 15,000 | 12 | – | yes |
| FUEL_FILTER | not electric | diesel: none; otherwise 60,000 | diesel: 24; otherwise 60 | diesel: 2; otherwise none | diesel only |
| GEARBOX_OIL | always | manual 80,000; otherwise 60,000 | 60 | – | not electric |
| DIFFERENTIAL_OIL | rear-wheel or 4x4 | 60,000 | 60 | – | yes |
| BRAKE_FLUID | always | – | 24 | – | yes |
| COOLANT | always | 100,000 | 60 | – | yes |
| POWER_STEERING_FLUID | always | 100,000 | 60 | – | no |
| AC_SERVICE | always | – | 24 | – | no |
| TIRES | always | – | 72 | – | yes |
| INSPECTION | always | – | 12 | – | yes |
| TIMING_BELT | not electric | 100,000 | 60 | – | yes (a chain engine is simply ignored by the user; the hint says so) |

- `PLAN_ITEM_TO_CATEGORY` maps every item, work items included, to a record category: ENGINE_OIL → oil change, air/cabin/fuel filter → filter service, gearbox/differential → transmission, brake fluid → brakes, coolant/power steering/A/C → fluids, tyres → tyre service, inspection → inspection, TIMING_BELT → engine service, BRAKE_PARTS → brake service, BATTERY → battery service, LIGHTS → light service, SUSPENSION → other, ENGINE_REPAIR → engine service, BODYWORK → other, ELECTRICAL → other. `deriveCategoryFromItems(items)` picks the first Plan item in enum order, else the first work item, else OTHER. It feeds history and cost reports only. Custom jobs (`custom_items`) are not work items and never affect the category.
- FE `PLAN_ITEM_CONFIG` holds the labels and icons of each item (translated via Transloco).

Usage profiles scale only the km interval (`multiplier`); months and oil-change counts are never scaled.

**Models (Prisma).**
- `Car.drivetrain` (`DrivetrainType`: FRONT / REAR / ALL_WHEEL, nullable) and `Car.engine_oil_viscosity` (`String?`, one of `OIL_VISCOSITIES`, validated with `@IsIn` in the DTO).
- `MaintenanceRecordPlanItem` — junction table between a `MaintenanceRecord` and a `PlanItemKey`. Unique per (record, item), cascade-deleted with the record, indexed by item. Exposed on the record DTO as `plan_items: PlanItemKey[]`.
- `CarMaintenanceSetting` is keyed by `(car, user, profile, item)` (it used to be keyed by category). Fields: `tracked`, `custom_interval_km`, `custom_interval_months`, `custom_interval_oil_changes`. It is sparse: a missing row means the catalog's `trackedByDefault` with no custom intervals.
- `MaintenanceProfile` — the named per-car/user profile container, unchanged.
- The old `MaintenanceRecord.service_category` column stays (defaults to `OTHER` when omitted) and is used for history and cost reports only.

**Linking records to the Plan.** A record is linked to a Plan item only through `MaintenanceRecordPlanItem`. Matching is by item, not by category: a record that ticks several items fills several bars. The category is never used by the Plan.

**Due math (per item).**
- "Last done" = the most recent record (by `service_date`, tie-broken by mileage) linked to the item.
- km progress = (current mileage − last done mileage) / km interval; months progress = elapsed months / month interval; oil-change progress = number of ENGINE_OIL-linked records with a `service_date` strictly after the last done record's date, divided by the oil-change interval.
- progress = the maximum of the dimensions defined for the item.
- Frontend: `history-auto-utility-fe/src/app/shared/utils/plan-items.util.ts` (`buildPlanItems` for tracked items, `listUntrackedPlanItems` for the "Not tracked" section). Mirrored server-side in `history-auto-utility-be/src/modules/maintenance-record/plan-due.util.ts` (`computePlanDueItems`) for the daily reminder job, which uses the default ("Normal") profile and ignores custom intervals (see `maintenance-reminders/FEATURE.md`). Change the rules in both places.

**API.**
- `POST` / `PUT /maintenance-record` take `plan_items?: PlanItemKey[]` (array, each value an enum member, unique). On update, a provided array replaces the record's set wholesale; an omitted one leaves it unchanged. Category resolution on the backend: **create** keeps `COMBUSTIBIL`; otherwise a non-empty `plan_items` derives the category, else the sent `service_category`, else `OTHER`. **Update** derives the category when `plan_items` is non-empty (unless `COMBUSTIBIL`); otherwise it keeps the record's existing category unless one is sent.
- `POST` / `PUT /maintenance-record` also take `custom_items` and `service_name` (see "Custom jobs" and "Service field" below), and `supplier_id` for business records.
- All record responses (single record, list endpoints, bootstrap) carry `plan_items`.
- Settings: `PUT car/:carId/maintenance-settings/:item` (item = `PlanItemKey`); the body accepts `custom_interval_oil_changes`. The setting DTO returns `item` (instead of category), `interval_oil_changes` and `is_custom_oil_changes`.
- Bootstrap no longer returns `maintenanceIntervals`; the default intervals come from the catalog on the frontend and the backend.
- Car DTOs (create / update / response) carry `drivetrain` and `engine_oil_viscosity`.
- Invoice extraction returns `plan_items`, filtered to the Plan items applicable to the car plus all `WORK_ITEM_KEYS` (always applicable). Cached invoice results from before this change have none, so they must be re-scanned to pre-tick anything.

**Frontend Plan pieces.**
- `add-maintenance-panel/` — `@Input() presetPlanItems: PlanItemKey[]` pre-ticks items when a new record opens. The "What was changed?" chips and suggestions use the Normal profile to compute each item's status. The Plan page's active profile is component-local state and is not shared with the panel. The section is hidden for fuel/charging entries.
- `maintenance-form/` (route wrapper for `/main/maintenance/add`) reads the `planItems` query parameter and passes it to the panel as `presetPlanItems`.
- "Mark as done" on the Plan page navigates to the global add route with `?carId=&planItems=KEY`.
- `plan/` (`MaintenancePlanComponent`) — the progress-bar page. Reads car, records and settings **from `BootstrapFacade`, not `MaintenanceState`** — this is why it updates live the moment `BootstrapState.maintenance` is patched, with no navigation needed. Shows tracked items as progress bars and untracked ones only in settings.
- `car-maintenance-settings-panel/` — per-item tracked on/off, km/month/oil-change overrides, the engine oil viscosity picker, and named profile management. Each interval row saves itself inline (row-level Cancel/Save), so the panel has no page-level save — only a close button, in `fspStart` (moved there from `fspEnd` on 2026-09-09 so close is on the left everywhere).
- `shared/component/dropdown/dropdown.component.ts` (`app-dropdown`) — used for the record form's currency picker, the Plan page's car/profile pickers and the viscosity picker.

**Frontend** — `history-auto-utility-fe/src/app/features/maintenance/`
- `maintenance.component.ts/.html` — Istoric list; works both as the general
  `/main/maintenance` route and, scoped to one car, as `cars/details/:id/istoric`.
- `add-maintenance-panel/` — the create/edit form (`AddMaintenancePanelComponent`).
  Notable pieces: `isFuelEntry` (ALIMENTARE short-circuit: hides the "What was
  changed?" section and forces the category to `COMBUSTIBIL`), `_categoryForSave`
  (applies the same derivation rules as the backend; the hidden
  `service_category` control only holds `COMBUSTIBIL` or the invoice suggestion),
  the "What was changed?" chips, suggestions and their "+ Add item" sheet (built on
  the panel's own `amp-part-sheet` pattern, because no shared sheet component
  exists), the "Other job…" custom-job chips (`custom_items`), the service field
  (`<app-autocomplete>`, see "Service field" below), part chips that open the part
  sheet in edit mode, and `_scanPhoto`
  (fuel receipt/odometer photo scanning; the resize, extraction call and
  retry/backoff on a transient AI failure live in `core/odometer-scan.service.ts`
  (`OdometerScanService`), shared with the car hub's update-mileage sheet).
  `_scanPhoto` stages the captured photo into `stagedAttachments` **immediately
  on capture**, before the scan request is even sent — not when the scan
  settles — so `save()` (which never blocks on scan status) still attaches the
  photo if the user saves while a scan is still 'scanning'/'retrying' (AI
  overloaded, retry backoff runs up to ~4.5 minutes). Only the auto-fill of
  fields and the capture tile's "done" thumbnail state depend on the scan
  actually resolving successfully (fixed 2026-10-07, two parts: first, a scan
  that came back undetected/wrong-document-type used to silently drop the
  photo instead of still attaching it; then, staging only on scan resolution
  — even with that first fix — still dropped the photo if Save was clicked
  before the scan resolved at all. Both left a fuel/charging entry's receipt
  or pump photo saved with no attachment. See `_unstageScanPhoto`, which makes
  retaking a photo for the same capture slot replace the previously staged one
  instead of attaching both — still exactly one attachment either way).
  `_afterSave()` also dispatches
  `MaintenanceFacade.refreshCarRecords(carId)` once, after its upload/delete
  `forkJoin` settles, whenever an attachment was actually added or removed —
  see "Attachment-meta refresh" below. Renders inside `<app-fullscreen-panel>`; its cancel/save buttons go
  into the panel's `fspStart`/`fspEnd` navbar slots — this is the reference
  implementation of the app-wide "page actions live in the top bar" convention
  (see the frontend `CLAUDE.md`). The duplicate full-width `.amp-btn-save-full`
  at the bottom of the form, and the one in the nested "Piesă nouă" sheet, were
  removed on 2026-09-09; `.amp-form` now carries the bottom safe-area inset
  itself so the last field still clears the gesture bar.
- `maintenance-form/` — thin route wrapper hosting the panel at `/main/maintenance/add`.
- `plan/` (`MaintenancePlanComponent`) — see "Frontend Plan pieces" above.
- `car-maintenance-settings-panel/` — see "Frontend Plan pieces" above.
- `record-detail/` — read-only view of one record. Projects **edit + delete**
  into the shared shell header's end slot (`create-outline` /
  `trash-outline`; the edit glyph was `pencil-outline` until 2026-09-09) and
  keeps the shell's back button. Edit flips an `editing` signal that renders
  `<app-add-maintenance-panel>` as a full-screen overlay on top, which brings
  its own close/save navbar.
- `state/` (`maintenance.actions.ts`, `.state.ts`, `.facade.ts`) — NGXS state
  wrapping the generated `MaintenanceRecordService` API client. Registered as
  an `NgxsModule.forFeature` provider in **two** separate route subtrees
  (`main.routes.ts`'s `cars/` subtree, and `maintenance.routes.ts`'s own
  routes) — both resolve to the same global NGXS `'maintenance'` slice, they
  are not independent copies.
- `shared/config/service-group.config.ts` (2026-12): service groups are computed, never stored.
  `groupsOfRecord(rec)` maps `plan_items` through `PLAN_ITEM_TO_GROUP` (fuel and legacy records
  without items fall back to `service_category`; custom-only records are General).
  `maintenance.component.ts` uses it for the filter panel (`availableGroups`, `activeGroup`),
  the row icon and the row title (`recordTitle`); the detail header uses `primaryGroupOfRecord`.
  Group colours are the global `.ri-grp--*` classes in `theme/hau-design-system.scss`. No schema
  change: `service_category` is still derived by the backend (`deriveCategoryFromItems`) and only
  kept for fuel/legacy records, reminders and the invoice suggestion. Its `OTHER` label now reads
  "General".
- `service-type.config.ts` (`SERVICE_TYPE_CONFIG`, 5 values: REPAIR,
  MAINTENANCE, IMPROVEMENT, PASSION, ALIMENTARE) and
  `shared/config/maintenance-category.config.ts` (`CATEGORY_CONFIG`, the 12
  `ServiceCategory` values) are two independent classification axes on a
  record — "what kind of expense is this" vs. "what part of the car does it
  concern." Neither links a record to the Plan; that is done only by the
  ticked Plan items (see "Linking records to the Plan").
- `shared/utils/plan-items.util.ts` (`buildPlanItems`, `listUntrackedPlanItems`) — the progress-bar math (see "Due math" above).
- `maintenance-deadline-items.util.ts` (`buildMaintenanceDeadlineItems`, this
  feature's own file) — the maintenance half of the car hub's deadlines card;
  `shared/utils/deadline-items.util.ts` only keeps the generic
  `CarDeadlineItem` shape and ordering math now (see `core/car-page/FEATURE.md`).
- Backend endpoint POST /maintenance-record/suggest-category (category-suggestion.service.ts, Gemini) exists but currently has no frontend caller.

**Backend** — `history-auto-utility-be/src/modules/maintenance-record/`,
`car-maintenance-settings/`, `car-maintenance-profiles/`
- Prisma models: `MaintenanceRecord` (`service_type`, `service_category`
  — defaults to `OTHER` when omitted —, `mileage`, `cost`, `currency`
  (defaults `"RON"`), `cost_ron`/`exchange_rate`/`exchange_rate_date`/
  `exchange_rate_source` (RON conversion, see "Currency conversion" below),
  `is_diy`, `labor_cost`/`notes` (see "Invoice scanning" below), `fuel_liters`/`energy_kwh`, `expiry_date`, `is_company_expense`,
  `supplier_id` — nullable FK into the supplier directory, see
  `features/supplier/FEATURE.md`; `onDelete: SetNull`, and the `plan_items`
  relation to `MaintenanceRecordPlanItem`,
  `service_name` (`String?`, max 80, the free-typed workshop name used by personal accounts, see "Service field" below),
  `custom_items` (`String[] @default([])`, see "Custom jobs" below)),
  `MaintenancePart` (free-typed `name`/`code`/`quantity`/`price`/`currency`, no catalog,
  cascade-deleted with the record and replaced wholesale on every update;
  `currency` is `String?`, where null means the record's currency). The
  record's parts total is `parts_cost Float?` + `parts_cost_currency String?`;
  both null means automatic (the sum of the parts, converted into the record currency). A null
  `parts_cost` forces a null currency. Both are validated with
  `@IsIn(INVOICE_CURRENCIES)` from `invoice-extraction.types.ts`, and `parts_cost`
  has `@Min(0)`. On update, both are left unchanged when not sent.
  Frontend (`add-maintenance-panel`): `partsTotal` / `autoPartsTotal` convert the
  priced parts into the record currency via BNR rates (see "Currencies of labor,
  parts and the parts total"); `_partNudge` (the cost adjustment on part
  add/edit/remove, async) adds the converted price unless an override exists;
  `partCurrencyOptions` is fixed to
  `COMMON_CURRENCIES`. On save, a part currency outside that list is sent as
  null, and the override currency is the record currency (null if outside it). A part whose currency
  equals the record currency is stored without one, so it follows later changes
  to the record currency. The parts-total sheet reuses the `amp-part-sheet`
  pattern.
  `CarMaintenanceSetting` (per-`(car, user, profile, item)` override, see "Models" above),
  `MaintenanceProfile` (named per-car/user profile container). Plan item
  definitions are in code, not a table: `plan-item.catalog.ts` (see "Plan model and catalog" above).
- `maintenance-record.service.ts` — CRUD; `_syncLastOilService` keeps
  `Car.last_oil_service_date`/`last_oil_service_mileage` pointed at the
  highest-mileage record linked to `ENGINE_OIL` on every create/update/delete
  (a narrow, item-specific side effect, separate from the general Plan due math).
- The reverse direction (`Car.last_oil_service_*` → a `MaintenanceRecord`)
  is done in `car/car.service.ts` by `createCar` and `updateCar`, both through a
  shared `createOilBaselineRecord` (create path fixed 2026-10-07; the update path
  came later — see "Known gaps" below). If the form submits
  `last_oil_service_date` and/or `last_oil_service_mileage` on create, the same
  Prisma transaction that creates the `Car` row also creates a `MaintenanceRecord`
  for it (`service_type: MAINTENANCE`, `cost: 0`, empty `description` — the
  record list/Plan both render the item or category label when `description`
  is blank, so no synthetic text is generated — `service_date` = the given
  date, or today if only a mileage was given), and links it to the
  `ENGINE_OIL` plan item via a `MaintenanceRecordPlanItem` row. This is what
  makes the Plan see an engine-oil baseline immediately instead of waiting for
  the car's actual next oil-change entry. `updateCar` calls
  `syncOilBaselineRecord` only when a `last_oil_*` field is in the payload: it
  creates a record only if the given date/mileage is newer than the latest
  `ENGINE_OIL`-linked record, and never a duplicate of the same day and mileage.
  Bulk fleet import goes through `createCar` once per row so it's covered
  automatically. The `Car` columns themselves are untouched/unchanged by this.
- After a successful create or update of a car, the frontend's
  `cars/` `car-details.state.ts` refetches that car's maintenance records and
  dispatches `BootstrapActions.PatchCarMaintenance`, so the Plan page shows the
  new baseline without a reload.
- `category-suggestion.service.ts` (`CategorySuggestionService`) — the AI
  fallback for category suggestion. Same construction/error-handling pattern
  as `document/gemini-extraction.service.ts` (`GoogleGenAI` client from
  `GEMINI_API_KEY`, silently disabled if unset, 503→`CategorySuggestionServiceUnavailableError`).
  Exposed via `POST /maintenance-record/suggest-category` on
  `MaintenanceRecordController` — stateless, suggestion only, doesn't save.

**Custom jobs (`custom_items`).**
- `MaintenanceRecord.custom_items` is a `String[]` (default empty). The DTO accepts at most 10 entries of 1–60 characters each; `sanitizeCustomItems` (BE `custom-items.util.ts`) trims them and drops duplicates case-insensitively, so the stored list is always clean.
- Custom jobs are history-only: they are not Plan items or work items, never affect reminders, the Plan or the category, and never get suggested. The expense-type rule counts a record with only custom jobs ticked as a Repair (see Functionality).
- Invoice results return `custom_items`: at most 5 entries, each at most 40 characters. The frontend appends them as custom chips when the scan is applied.

**Service field (`add-maintenance-panel`).**
- The field is an `<app-autocomplete>` (`shared/component/autocomplete/`, selector `app-autocomplete`): a searchable select that reuses the dropdown panel tokens and `DropdownOption`, with a clear button and an `allowCreate` create row. Use it for any "pick-or-create from a list" field. The vehicle catalog combobox stays a separate component.
- Account mode is decided by `SessionContextService.isBusiness()`:
  - business, with the `supplier` feature flag → `supplier_id` (suggestions from `SupplierApiService`; pick-only, `allowCreate` is off because the org supplier list is managed elsewhere; `onSupplierCreate` is unused);
  - personal → `MaintenanceRecord.service_name` (free text). Suggestions are the distinct `service_name` values from the bootstrap maintenance map, newest first.
- Backend: when `supplier_id` resolves, `service_name` is stored as null. A personal user's `supplier_id` is silently ignored (`SupplierService.resolveLinkedSupplierId`).
- The DIY checkbox clears and disables this field and sets labor to 0.

**Frontend** — invoice scanning and the expense-type rule (`add-maintenance-panel`).
- `_autoSetType()` order: invoice type, else REPAIR if only repair work items or custom jobs are ticked, else MAINTENANCE if any item is ticked.
- Part chips open the part sheet in edit mode. Editing a part clears its `scanned` flag, so it is no longer treated as scan-sourced and is replaced on re-scan. Total nudges on add, edit and remove are unconditional.

### History "All cars" filter (2026-10-23)

`MaintenanceComponent.allMode` (signal) + `viewAll$` (all && >1 cars); `records$` switches to the
unfiltered `facade.records$` then. The dropdown has an `ALL_CARS = 'all'` first option (>1 cars
only; key `maintenance.allCars`). Default on `/main/maintenance` without `?carId=`. `?carId=` is
(re)applied by `_applyCarIdParam()` from `ngOnInit` and `ionViewWillEnter`, only when its value
changed since last applied (cached Ionic page; a manual dropdown choice survives plain back
navigation). In all mode each row shows the car name (`.mn-record-item__car`, `carLabelFor`). The add panel gets `selectedCarId = null` in all mode and falls back
to `cars[0]`.

### Custom reminders

- **Backend:** `MaintenanceRecord.reminder_title` (`String?`, max 80 characters,
  trimmed) is saved by `maintenance-record.service.ts` only alongside
  `expiry_date`, and is nulled whenever `expiry_date` is cleared.
- **Reminder payload and email:** the record-date reminder payload carries
  `reminderTitle`. The mail template's subject uses it for the EXPIRY stage
  (HTML-escaped).
- **FE notifications:** the notifications panel's `maintenanceDueSubject`
  prefers the title for the EXPIRY stage.
- **FE Plan:** `plan.component` builds `CustomReminder` entries from records
  that have an `expiry_date`, and navigates to
  `/main/cars/details/:carId/istoric/:recordId` (same as the history list).
- **FE form:** in `add-maintenance-panel` the `reminder_title` control is
  required only while the reminder toggle is on.
- **Totals default:** cost and labor default to 0 on the form. The invoice scan
  treats a 0 as empty. Two translation keys are unused now and left in place:
  `maintenance.form.fields.partsCost` (there is no parts-cost field) and
  `maintenance.form.performedBy.service` / `.diy` (the service/DIY wording was
  replaced by the service field and the DIY checkbox).

### Invoice scanning (2026-10-22)

**Backend** — `history-auto-utility-be/src/modules/maintenance-record/invoice-extraction/`
- `POST /api/maintenance-record/extract-invoice` on `MaintenanceRecordController`
  (`maintenance-record.controller.ts`). `FilesInterceptor('files')`, max 3 files
  of 20 MB each, memory storage; accepts pdf/jpeg/png/webp. Optional `car_id`:
  when given, a car access check runs and the car's context is added to the
  prompt. `lang` is `ro` | `en` | `ru`; the frontend sends
  `TranslocoService.getActiveLang()`.
- `invoice-extraction.service.ts` — Gemini via `@google/genai`, model from
  `GEMINI_MODEL` (default `gemini-3.6-flash`), constrained by a `responseSchema`
  and a `systemInstruction`. One call per scan, all files sent together as
  `inlineData`. On 503/429/504 it retries the
  primary model once (1.5 s delay), then tries `gemini-3.5-flash`; each attempt is
  capped at 35 s and the whole Gemini phase at 75 s, after which the 503 message is
  returned. Other Gemini errors → 400. There is no Cloudflare fallback (too
  imprecise for invoices, image-only, one document per call). Everything unavailable or no API key → 503.
- `invoice-extraction.prompt.ts` — the prompt. It opens with an **OUTPUT LANGUAGE
  RULE** (title and notes are written in the requested `lang`; part names stay as
  printed); the title and notes examples are given per language. It asks the model
  to report which Plan items the documents show were done (`plan_items`), with the
  Romanian term rules described above, and to list up to 5 `custom_items` for work
  that fits no option. The exported `INVOICE_PROMPT_VERSION` (currently `'v3'`) is
  part of the cache key, so changing the prompt means bumping it.
- `invoice-reconciliation.ts` — a pure function. The model only extracts raw
  per-document lines; ALL arithmetic (dedupe, VAT handling, totals, mismatch
  checks, currency conversion) happens in code. Covered by
  `invoice-reconciliation.spec.ts`. `plan_items` are filtered to the items
  applicable to the car.
- `invoice-extraction.types.ts` / `.dto.ts` — internal types and the request DTO.
- AI usage: feature key `maintenance_invoice_extract`. `assertQuota` runs before
  the call; results are cached per user by the ordered file hashes + lang +
  `car_id` + `INVOICE_PROMPT_VERSION` (only detected results are cached); usage is
  recorded per call. Over a limit the scan is refused by the quota check, not
  answered with an empty result.
- Mixed currencies are converted with `ExchangeRateService` (BNR).

**Response contract** — `detected`, `service_type`, `service_category`, `plan_items`, `custom_items` (max 5, ≤40 chars each), `title`,
`notes`, `service_date`, `mileage`, `supplier_name`, `currency`, `parts[]`
(`name`, `code`, `quantity`, `unit_price`, `total`, `source`), `labor[]`
(`description`, `amount`, `source`), `totals` (`parts`, `labor`, `other` — always
0, `discount`, `grand_total`, `documents_total`), `documents[]`, `warnings[]`
(`code`, `params`). Warning codes: `TOTAL_MISMATCH`, `MIXED_CURRENCY`,
`DUPLICATES_MERGED`, `UNREADABLE_DOCUMENT`, `MISSING_PRICES`, `VAT_UNCLEAR`.

**Schema** — `MaintenanceRecord.labor_cost Float?` and `notes String? @db.Text`
(new columns). A part's `price` is the **line total**, not the unit price.

**Frontend** — `history-auto-utility-fe/src/app/features/maintenance/invoice-scan/`
- `app-invoice-scan` child component: file picking, resizes images to 2000px for
  the request only (the originals are kept for upload), emits `applied` and
  `filesChange`, exposes `reset()`.
- `invoice-extraction.service.ts` calls the endpoint with `HttpClient` directly,
  because the generated API client is stale and was not regenerated.
- `add-maintenance-panel` applies the result in `onInvoiceApplied`: scanned parts
  are flagged `scanned` and replaced on re-scan, manually added parts are kept,
  and cost = `grand_total` + manual parts. The returned `plan_items` (repairs and
  bodywork/electrical included) pre-tick the "What was changed?" chips; the
  returned `custom_items` are added as custom chips; the returned service type
  goes to the expense-type control under the `_typeTouched` rule below, and the
  suggested category goes into the hidden `service_category` control. The labor
  baseline `_lastLaborCost` is reset so later price nudges stay correct. A local
  `WithInvoiceFields<T>` type covers `labor_cost`/`notes` until the client is
  regenerated.
- Originals are uploaded in `_afterSave` with upload context `maintenance_invoice`
  (`UploadedFile` table, R2). Download goes through `GET /upload/:id/url?download=1`.
- Record detail shows notes, labor and an invoices section; list rows get
  `invoicesCount` from the backend.
- **Expense type and field rules (`add-maintenance-panel`).** The expense-type
  control is the service-type picker; `expenseTypeOptions` excludes ALIMENTARE.
  The panel tracks `_typeTouched`, which is true on edit, when the caller passed
  `initialServiceType` (the fuel shortcut in `maintenance.car-page.ts`, and the
  wishlist), or after the user picks a type via `selectServiceType`. While it is
  false, `_autoSetType()` runs on every tick change and on invoice apply, using
  the order in Functionality (invoice type, else REPAIR if only repair work items
  or custom jobs are ticked, else MAINTENANCE if any item is ticked). On invoice
  apply, a field is overwritten only if it is empty and untouched, was filled by a
  previous scan, or is a defaulted field (date, currency, DIY).
- **Invoice prompt (BE `invoice-extraction.prompt.ts`).** Title: at most 50
  characters, with no invoice number, supplier or prices. Notes: 1–2 plain
  sentences with no prices (the older instruction to copy recommendations from the
  service report was dropped). `service_type` guidance: MAINTENANCE = oils, fluids,
  filters, timing belt, ITP; REPAIR = worn or broken parts (brake pads/discs,
  suspension, battery, lights, engine repair, bodywork, electrical).

**Known limitations**
- Deleting a maintenance record doesn't delete its uploaded files (attachments or
  invoices) — orphaned rows and R2 objects (pre-existing).
- `getFilesForContext` only returns files uploaded by the requesting user, so on
  shared cars another user's invoices aren't listed.
- Scanning is available only in add mode.
- Scan results are cached per file hash, language, car and prompt version, so a
  prompt change only takes effect once `INVOICE_PROMPT_VERSION` is bumped.
- Not yet tested with real invoices on dev at the time of writing.

### Linking records to the Plan — and what changed (2026-10-22)

- The Plan was previously linked to records through a single category, so one
  service that changed oil, air and cabin filters only filled one bar. It is now
  linked through explicit items (`MaintenanceRecordPlanItem`, many-to-many), and
  the category no longer drives the Plan.
- **Data migration**: `history-auto-utility-be/prisma/manual-migrations/2026-10-22-plan-items.sql`
  is part of the test and prod rollout; follow the order of steps given in the
  file. The Plan backfill only maps the unambiguous categories: OIL_CHANGE →
  ENGINE_OIL, TRANSMISSION_SERVICE → GEARBOX_OIL, TIRE_SERVICE → TIRES and
  INSPECTION → INSPECTION. Other old records stay unlinked (they no longer show
  on any Plan bar), and settings for categories with no item mapping were
  dropped. A separate `-- work items` block gives the matching repair item to
  records in BATTERY_SERVICE (battery), LIGHT_SERVICE (lights), ENGINE_SERVICE
  (engine repair) and BRAKE_SERVICE (brake parts). These are history-only and
  never appear on the Plan. The dev database has had this work-items backfill
  applied.

### Cross-store sync (2026-09-06 fix, `CarDetailsState` copy removed 2026-10-03)

Maintenance records are cached in two separate places: `MaintenanceState.records`
(flat, used by Istoric/add/edit) and `BootstrapState.maintenance`
(`Record<carId, MaintenanceRecordDto[]>`, used live by the Plan page, the car
hub's Istoric tile count and its deadline source). Nothing kept them in sync:
`MaintenanceState`'s create/update/delete-success handlers additionally
dispatch `BootstrapActions.PatchCarMaintenance(carId, recordsForThatCar)`,
which both keeps the Plan page's `combineLatest` off `BootstrapFacade.maintenance$`
current immediately, and (since `MaintenanceComponent.loadAll()` re-hydrates
from that same Bootstrap snapshot on every entry when it's still within its
TTL) stops Istoric from reverting to stale data. A third copy used to live in
`CarDetailsState.maintenanceRecords` (`cars/`'s own state, loaded via a
dedicated per-car fetch, reloaded on every `CarsDetailsComponent.ionViewWillEnter()`
since `IonicRouteStrategy` means its `ngOnInit` route-param subscription won't
re-fire on simple back-navigation to the same car) — removed in the 3d-2
refactor once the car hub's own data (the Istoric tile count, the deadline
source) moved onto `BootstrapFacade.maintenance$` directly: that copy is
already patched by the dispatch above, so the dedicated `cars/`-owned fetch
and its `ionViewWillEnter` reload were redundant, not a second source of
truth that needed preserving.

### Attachment-meta refresh after save (2026-10-07 fix)

`MaintenanceRecordDto.attachmentsCount`/`thumbnailUrl` are computed server-side
by `MaintenanceRecordService._withAttachmentMeta()` — which only the **list**
endpoints run (`GET .../all`, `GET .../car/:carId`, both used at bootstrap).
`POST /maintenance-record`, `PUT /maintenance-record/:id` and even
`GET /maintenance-record/:id` all return the bare record with neither field.
`CreateRecordSuccess`/`UpdateRecordSuccess` push that bare API response
straight into `MaintenanceState.records` (and patch it into
`BootstrapState.maintenance`), so — before this fix — the Istoric list row's
thumbnail/📎 badge (`maintenance.component.html`'s `#recordRow`, bound to
`rec.thumbnailUrl`/`rec.attachmentsCount` via `<app-action-list-row
[imageUrl]>`) stayed on the generic category icon with no count for the rest
of the session, even though the attachment itself saved and loaded correctly
everywhere else (the record detail page, which loads attachments independently
via `UploadService.getFilesForContext`, was never affected). Only a hard
reload (a fresh bootstrap fetch) picked up the correct thumbnail/count.

Fixed by having `add-maintenance-panel.component.ts`'s `_afterSave()` dispatch
`MaintenanceActions.RefreshCarRecords(carId)` (via
`MaintenanceFacade.refreshCarRecords()`) once its attachment upload/delete
`forkJoin` settles — but **only** on the branch where an attachment was
actually added or removed (the existing early-return for "nothing to
upload/delete" skips it, so an ordinary save with no attachment changes still
does zero extra requests — one refresh per save, not one per file, and never
for a save that didn't touch attachments). The action calls
`GET /maintenance-record/car/:carId` (already attachment-meta-enriched) and
`RefreshCarRecordsSuccess` replaces that car's slice of `MaintenanceState.records`
wholesale with the fresh copy, then dispatches the same
`BootstrapActions.PatchCarMaintenance(carId, records)` the create/update/delete
success handlers already use — so `BootstrapState.maintenance` stays
consistent via the identical mechanism, not a second one. A failed refresh is
swallowed (the save itself already succeeded and closed the form; the list
just stays stale until the next full reload, same as before this existed).
Applies to both create and edit (adding/removing attachments on an existing
record goes through the same `_afterSave()` path).

### Currency conversion (BNR) — mirrors Document's premium conversion

A maintenance record's `cost` has its own currency and a RON equivalent,
computed the same way as `Document.premium`/`premium_ron` (see
`features/documents/FEATURE.md`'s "Currency conversion (BNR)" for the full
design — this is a smaller copy of it, not a separate implementation).

- **Frontend:** next to the cost field (all three places it appears in
  `add-maintenance-panel` — the ALIMENTARE/electric layout, the
  ALIMENTARE/fuel layout, and the general repair/maintenance layout — see
  `.amp-currency-dropdown` in the component's SCSS) is an `<app-dropdown>`
  fed by the same `shared/config/currency.config.ts` (`COMMON_CURRENCIES`/
  `DEFAULT_CURRENCY`) the documents form uses. Defaults to the detected currency (`DefaultCurrencyService`, see
  `core/currency/FEATURE.md`, RON fallback) on a new record; a part's picker stays limited to
  `COMMON_CURRENCIES`, so an unsupported detected currency falls back to RON there; an edit loads the record's own stored currency. A fuel/charging
  photo scan (`_scanPhoto`/`_applyReceiptResult`) sets the currency alongside
  the cost, but only when the cost field was still empty (same guard as the
  cost auto-fill itself) and only when the scan actually returned a currency
  — it never overwrites a value the user already typed.
- **Columns on `MaintenanceRecord`** (same names/shapes as `Document`'s,
  except `currency` defaults to `"RON"` instead of being nullable): `currency`,
  `cost_ron`, `exchange_rate`, `exchange_rate_date`, `exchange_rate_source`.
  Computed server-side in `maintenance-record.service.ts`
  (`convertCost`/`recomputeConversionForUpdate`), never accepted from the
  client beyond the plain `currency` string.
- **Transaction date = `service_date`** (there's no separate "issue date" on
  a maintenance record) — the BNR rate in force that day, or the last one
  published before it. Moving `service_date` on an update re-rates the
  conversion; changing an unrelated field does not.
- Maintenance records have **no manual `exchange_rate` override** on create/
  update (unlike documents, which accept one) — every non-RON conversion goes
  through the BNR lookup. This is the one place the two features' DTOs
  differ; add one later if a manual-rate need shows up here too.
- Same failure behavior as documents: if BNR is unreachable or doesn't list
  the currency, the record is still saved with the four conversion columns
  null, logged as a warning, never retried automatically.
- **Anything that sums `cost` across records must use `cost_ron ?? cost`
  instead** — a raw sum would add different currencies together. Fixed at:
  `fleet-cost.service.ts`'s three raw SQL `SUM(...)` queries (business fleet
  cost dashboard), `reports.component.ts`'s `_buildViewModel()` (total cost,
  category breakdown, monthly bars — see `features/reports/FEATURE.md`), and
  `maintenance.component.ts`'s `getYearSummary()` (Istoric's per-year total).
  A single record's own display (history list row, record detail) shows the
  amount in its *own* currency instead — see "Viewing a single record" above.
  The derived price-per-liter/price-per-kWh figures (record detail, and the
  "calculated" hint in the fuel/charging form) follow the same record's/form's
  currency too — `pricePerLiterUnit`/`pricePerKwhUnit` take a `currency` param
  (`{{currency}}/L`, `{{currency}}/kWh`) instead of a hardcoded "RON/L"/"RON/kWh".
- Backfill: on **dev**, the 101 existing records (all RON) were given
  `currency = 'RON'` via the column default and `cost_ron = cost`,
  `exchange_rate = 1` by hand (2026-10-07). Test/prod will need the same
  one-line `UPDATE` when this ships, same as documents' backfill note.

### API client note

`history-auto-utility-fe/api-backend.yaml` (input to `npm run api-gen`) is
badly stale relative to the backend's current `prisma/swagger.yaml`, and a
full regen has previously deleted DTOs still imported elsewhere (missing
`@ApiResponse` decorators on a couple of controllers hide those types from
Nest's swagger reflection — not fixed yet). Because of this,
`POST /maintenance-record/suggest-category` has no frontend caller, so it is not
in the generated client. If a frontend caller is added, it should use the
generated client once `api-backend.yaml` is properly resynced (or call
`HttpClient` directly against `ApiConfiguration.rootUrl` until then). The
generated client's maintenance models are hand-patched for `plan_items`,
`drivetrain`, `engine_oil_viscosity`, `custom_items`, `service_name`, `labor_cost`,
`notes` and the item-keyed settings, since a regen would drop them.

### AI usage guard

The category-suggestion endpoint (`POST /maintenance-record/suggest-category`)
is covered by the AI usage guard described in `history-auto-utility-be/src/modules/ai-usage/FEATURE.md`. Over a limit it
skips rather than erroring: it returns a `null` suggestion. No frontend code
currently calls this endpoint (see "API client note" above), so the guard applies
to it only for any future caller. The invoice scan (`maintenance_invoice_extract`,
see "Invoice scanning" above) is guarded too and counted per call.

### Currencies of labor, parts and the parts total (2026-10-23)

- Labor has no currency picker: it is always in the record's total-cost currency (suffix and a short hint
  follow the `currency` control via `recordCurrency`); `labor_cost` has no currency column.
- Each part keeps its own currency (`MaintenancePart.currency`, null = record currency). Parts in another
  currency are converted into the record currency at the BNR rate of the service date, both for the
  displayed parts total ("Parts: ≈ 1,234 MDL" + note) and for the auto-nudge of the total cost
  (`_partNudge`, async). No rate -> that part is left out and a warning shows instead of the note.
- The "Edit parts total" override is entered in the record currency (no dropdown); `parts_cost_currency`
  is saved as the record currency (null if the record's currency is one the backend can't store). Changing
  the record currency keeps the number and the currency follows.
- Once the override differs from the computed sum (`partsOverridden`), part chips (form and detail view)
  hide per-part prices; the part edit sheet still shows the stored price with a muted "may not be exact"
  hint. Resetting the override brings the prices back.
- Detail view: chips use `part.currency || rec.currency`; the subtotal is the override when set, else
  per-currency sums (no conversion on the read-only view).
- Rates: backend `GET /exchange-rate?from=EUR&to=MDL&date=YYYY-MM-DD` (`ExchangeRateController`,
  `@Scope('personal','business')`, no feature key) returns `{ rate, date, source: 'BNR' }` (cross rate
  through RON from `ExchangeRateService.getRonRate`; 404 when BNR has no rate). Frontend
  `core/exchange-rate.service.ts` (hand-written, not in the stale OpenAPI client) caches per (from,to,date);
  the panel warms the cache when the service date, record currency or a part changes. The backend's
  `cost_ron` conversion is unchanged (cost is in the record currency).

### Validation on Save (2026-10-23)

- Save is never disabled for an invalid form (only while saving/uploading). Every field is an `<app-form-field>`
  (shared, see `shared/component/form-field/FEATURE.md`): built-in input mode for title, date, mileage, kWh/liters and
  reminder title; projection mode for dropdowns (car picker), `<app-autocomplete>` (workshop/supplier), textareas and
  the amount + currency pair (currency `<app-dropdown>` in the `fieldSuffix` slot). The "filled from photo" tag and the
  reminder's "Remove" link use the `fieldLabelExtra` slot. `save()` calls `revealInvalidFields(form, _elRef)`, which
  marks everything touched, scrolls to the first `.hau-field--error` and focuses it. Asterisks are automatic from
  `Validators.required` (so the title asterisk follows the ALIMENTARE description toggle) and messages are the common
  `shared.formField.errors.*` keys (`maintenance.form.validation.*` keys are now unused). There is no component-local
  field CSS any more (`.amp-box` only survives for the non-field plan-items card). There is no toast (Ionic toasts have
  the same stacking problem as the alert above).

### Plan settings panel fields (2026-10-23)

The per-item interval editor in `car-maintenance-settings-panel` uses `<app-form-field>` (km, months, oil-changes number inputs with `min` 0 / 0 / 1 matching the backend DTO; the oil viscosity dropdown is projected into a field). Each edit row is a template-driven `<form #editForm="ngForm">`; `saveEdit(row, editForm)` runs `revealInvalidFields`. The tracked toggles stay `ion-toggle`.

### Unsaved-changes guard and plan sheet footer (2026-10-23)

- `AddMaintenancePanelComponent` snapshots a JSON signature (`_stateSignature()`: raw form values,
  parts, plan items, custom items, labor, parts-total override, reminder toggle, energy mode, staged
  attachments/invoices by name+size, removed attachment ids) at the end of `ngOnInit`, i.e. after
  edit-record load and query-param/preset prefill. `hasUnsavedChanges()` compares the live signature
  to it; an invoice scan changes form/parts so it counts. `canDeactivate()` shows an in-panel
  confirm (`confirmDiscardOpen`, `resolveDiscard()`, `shared.unsavedChanges.*`; its own `appOverlayBack` makes
  device Back = Stay). It must NOT be an Ionic `AlertController` alert: the panel is reparented to `<body>` at z-index 500
  while Ionic overlays live inside `ion-app` (a stacking context), so the alert rendered behind the panel and the X /
  Back appeared dead. Any exception in dirty detection falls back to "allow leave". Discard sets `_allowLeave` so the follow-up
  `closed` -> `goBack()` navigation isn't prompted twice; `_afterSave()` sets it too.
  `requestClose()` (X button and `app-fullscreen-panel` `closeRequested`) = confirm then `close()`.
  `beforeunload` HostListener mirrors the cars form.
- Add route: the shared `unsavedChangesGuard` (`core/navigation/unsaved-changes.guard.ts`, also used by
  cars and documents forms) delegates to the panel via `MaintenanceFormComponent.canDeactivate()`.
  Only the dialog differs: routed pages use `UnsavedChangesService` (Ionic alert); Istoric keeps its in-panel one.
  Texts for all of them: `shared.unsavedChanges.*`.
  Record-detail edit overlay and the Istoric list overlay need no change: they only listen to `closed`.
- The plan-items sheet is header / scrolling body / `.amp-part-sheet-footer` (sticky, safe-area aware)
  holding the full-width `.amp-plan-done`. The other `amp-part-sheet`s keep their primary action in the
  navbar, so they have no below-the-fold button.

### Refuel/charging rollups (2026-12-10)

All client-side in `maintenance.component.ts/html/scss`, from the records the page already loads. A record is a refuel entry when `service_type === 'ALIMENTARE'` **or** `service_category === 'COMBUSTIBIL'` (`isRefuel`; MyBMW imports can carry another service_type). It is "charging" (`isCharging`) when its car's `fuel_type` is `ELECTRIC`, or it has `energy_kwh` and no `fuel_liters` (plug-in hybrids). `buildTimeline()` turns the filtered, newest-first records into `TimelineItem`s: plain `rec` items and `RefuelMonth` rollups keyed by car + charging/fuel + year-month (not on the Upcoming tab). Totals: cost in the entries' currency, or `cost_ron`/RON when currencies are mixed. Expanded state: `openRollups` signal (not persisted). The "Refueling" chip toggles `refuelPrefs` (key = car id or `all`), persisted in `localStorage` under `hau.maintenance.showRefuel.<key>` (try/catch); `getFiltered` drops refuel records when hidden. The other chips' `serviceTypeFilter` excludes refuel records. Year header text comes from `yearSummaryLabel()` (keys `maintenance.yearGroup.summary/energy`, which replaced `getYearSummary`). Stats: `energyThisMonth` in `_computeStats`, shown instead of the oil card when the selected car is ELECTRIC and not in "All cars". Keys: `maintenance.refuel.*`, `maintenance.stats.energyThisMonth`. Row delete has no confirmation (same as the swipe delete); the edit form has no delete action. Styles: `.mn-refuel*`.

Consumption maths lives in `refuel-consumption.util.ts` (pure: `sortSeries`, `sessionDeltas` -> per-entry `{kmSince, per100, gap}` by record id, `per100` from `rollingConsumption`, `monthConsumption`, `overallConsumption`; constants `MIN_KM` 50, `ROLLING_KM` 150/400, gap limits 500/1500, plausible ranges). `buildTimeline(displayRecords, allRecords)` builds each car's charging/fuel series from all records (not the filtered list), computes deltas once per series and attaches them to `RefuelMonth.deltas`; the overall average only uses rows with a known non-gap delta; the month card uses `monthConsumption` (odometer span, see Functionality) (rows missing amount or cost drop out of that numerator and denominator). `_avgCharging` feeds `stats.avgCharging` (single car only; cost per 100 km uses only rows with a cost and needs 50 km). Keys `maintenance.stats.avgEnergy/avgEnergyCost`; consumption text reuses `maintenance.detail.fuel|charge.consumptionValue`. Row layout switches to two lines under 600px by CSS only (`.mn-refuel__row-main` grid).

Charging losses: the list endpoints (`getAll`/`getAllByUser`, also bootstrap) already return `charging_loss_kwh/pct` and `battery_energy_kwh` (backend `computeChargingLoss`); the FE DTO had them. `_finishMonth` sums loss kWh and divides by the energy of the same rows; `lossNeedsCapacity` = no row has a loss, SoC present, car `battery_capacity_kwh` null. Keys `maintenance.refuel.loss*`. Not shown on the stats card.

### Known gaps / things not done

- The viscosity picker can't be cleared once a value is set.
- Battery, lights, brake parts, suspension, engine repair, bodywork and electrical
  are not Plan items. They are repair work items, recorded in history only, with
  no Plan bar, reminder or setting. Custom jobs are history-only in the same way.
- Business accounts without the `supplier` feature flag show no service field
  (business and personal workshop lists are deliberately decoupled;
  `service_name` is personal-only).
- Custom interval overrides are possible only inside named custom profiles, not
  on the built-in profiles (Normal / Intensive / Occasional).
- Cars created before the 2026-10-07 `createCar` fix that already had
  `last_oil_service_date`/`_mileage` set have no engine-oil record, so their
  engine oil item shows "untracked". The backfill is the `-- synthetic oil
  records` block (b) in `history-auto-utility-be/prisma/manual-migrations/2026-10-22-plan-items.sql`;
  on `hau_db_dev` it matches 1 car (id 152) and has NOT been applied yet.
- Records that couldn't be mapped to a Plan item by the 2026-10-22 migration
  remain unlinked (see the migration note above); they show in history but not
  on the Plan.
- `MaintenanceState`'s dual NGXS provider registration (see Frontend above)
  is a pre-existing architectural quirk this change didn't introduce or fully
  resolve — it happens to be harmless because NGXS state is a global
  singleton regardless of how many `forFeature` calls register it.
- `_syncLastOilService` ignores records without mileage, so for a car whose only
  `ENGINE_OIL` record is date-only, a later record edit or delete can null
  `Car.last_oil_service_*`. The Plan is unaffected.
- `car.service.ts`'s synthetic engine-oil record created from the car form's
  last-oil-service fields on create and update (see above) is inserted via a raw
  `tx.maintenanceRecord.create` with `cost: 0` and no `currency`/conversion
  fields set explicitly — it gets `currency: 'RON'` from the column default
  but `cost_ron` stays null. Harmless (every cost-summing site falls back to
  `cost` when `cost_ron` is null, and the cost itself is always 0 here), but
  worth knowing if that creation path is ever changed to carry a real cost.

- **Record detail → edit (fixed 2026-12-10):** the detail page opens `add-maintenance-panel` for editing and must pass `[cars]` and `[selectedCarId]` (from `MaintenanceFacade.cars$` / `record.car_id`); without them the panel can't resolve the car and silently hides the whole "What was changed?" block. The detail's "What was changed" card is `workItems(rec)` in `maintenance-record-detail.component.ts` (group icon per item).

### Possible-duplicate check on create (2026-12)
Backend 409 `POSSIBLE_DUPLICATE` on `POST maintenance-record`. `MaintenanceState.createRecord` does not raise the error toast for it (just clears `submitting`); `add-maintenance-panel._send()` asks via the shared `DuplicateExpensePromptService` and resends with `duplicate_resolution`/`merge_into` (cast on the DTO - generated client untouched). A merged response (`merged_with`) replaces the existing row in state (no second row) and shows the merged toast instead of the create-success toast; uploads use the returned id via `getLastSavedId()`.

**Photo/invoice upload failure (2026-12-15).** Functionality: if a record saves but a photo or invoice cannot be uploaded, the form stays open with a message ("Record saved, but the files didn't upload. Please try again."). The form is now editing the saved record (no duplicate on retry), the files that failed stay in the form, the ones that uploaded appear as existing attachments, and Save retries only the failed ones. Implementation: `add-maintenance-panel._afterSave` wraps every delete/upload in `catchError`; on any failure (and when `MaintenanceFacade.getRecord(savedId)` finds the record in state) it sets `editRecord` to the saved record (so `_send` goes through `updateRecord` and the duplicate prompt never fires), drops the uploaded staged files, keeps failed ones plus failed deletes, reloads the existing files via `_loadExistingFiles`, resets `_allowLeave` and shows `filesFailed` (`.amp-error`, same look as trips' `.tep-error`, key `maintenance.form.photosFailed`). `submitted` is emitted only when everything succeeded (the list is refreshed either way). Known limits: the invoice-scan block and fuel-entry shortcuts follow `editRecord`, so after a partial failure on a fresh record they behave as in edit mode.
