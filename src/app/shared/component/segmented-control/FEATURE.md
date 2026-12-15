# Segmented control (`<app-segmented-control>`)

## Functionality
A compact pill switch for choosing exactly one of a few short options shown side by side (for example Fuel / Electric on a hybrid car's fill-up). The selected option is highlighted; it can be operated by tap/click or with the keyboard arrow keys (Home/End jump to the first/last option). Options can optionally carry an icon. The switch comes in two looks: the default compact pill, and an accent look with a bordered track, plain-coloured unselected options, an accent-filled selected option and a touch-friendly height (used for the Expenses / Diary tabs of a trip).

## Implementation
- `shared/component/segmented-control/segmented-control.component.*`, standalone, selector `app-segmented-control`.
- Inputs: `options: { value: string; label: string; icon?: string }[]` (labels already translated, e.g. built in the template with the `transloco` pipe), `value`, `ariaLabel`, `size: 'sm' | 'md'` (default `md`, the original Istoric look), `tone: 'default' | 'accent'` (default `default` = the original look; `accent` = bordered track, normal-colour unselected text, accent-filled selected tab, 44px min height). Output: `valueChange` (emits the new value only when it changes).
- a11y: `role="radiogroup"` with `role="radio"` + `aria-checked` buttons, roving tabindex, arrow/Home/End navigation (selecting on move, as native radios do).
- Look is the former `.amp-segmented` of the Istoric add panel. Used by `add-maintenance-panel` and `trip-expense-panel` (Fuel / Electric). Not for 5+ options or long labels (use `<app-dropdown>`). Icon-only view toggles stay in `view-mode-toggle`.
- Icons passed via `icon` must be registered by the host page with `addIcons`.
