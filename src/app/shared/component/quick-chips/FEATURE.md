# Quick chips (`<app-quick-chips>`)

## Functionality

A row of small rounded shortcut buttons shown under or next to a form field to fill it in one tap: "Now" / "Today" for dates, "Use my current location" and "Pick on map" for places. A chip can show a spinner while its action is running, and is then not tappable.

## Implementation

- Code: `shared/component/quick-chips/quick-chips.component.ts` (inline template and styles). Inputs: `chips: QuickChip[]` (`{ id, label, icon?, busy? }`, label already translated); output `chipClick(id)`. Purely presentational: the host decides what each id does.
- Used by `<app-place-field>` and the trips expense / memory panels (When chips). It replaced the copy that lived in `features/trips/` and the duplicated pill CSS in place-field; new "fill this for me" shortcuts should reuse it rather than add another pill style.
