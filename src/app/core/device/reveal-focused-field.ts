/** Input types that never open the on-screen keyboard (native pickers, toggles, buttons). */
const NON_TEXT_INPUTS = new Set([
  'button', 'checkbox', 'color', 'date', 'datetime-local', 'file', 'hidden', 'image',
  'month', 'radio', 'range', 'reset', 'submit', 'time', 'week',
]);

/** Clearance kept above the field: the shell header floats over the scrolled content. */
const TOP_CLEARANCE_PX = 72;
const BOTTOM_CLEARANCE_PX = 16;
/** A field taller than the free space is left alone while at least this much of it is visible. */
const TALL_FIELD_MIN_VISIBLE_PX = 100;

/** Whether focusing this element opens the on-screen keyboard. */
export function isTextField(el: Element | null): el is HTMLElement {
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type) && !el.readOnly;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly;
  return el instanceof HTMLElement && el.isContentEditable;
}

/**
 * Scrolls a focused text field into the area left free by the keyboard; does nothing when it is
 * already visible. Call it after the web view has been resized. Only the nearest scroll container
 * moves: `scrollIntoView` would also shift the shell's `overflow: hidden` wrappers.
 */
export function revealField(el: HTMLElement): void {
  const scroller = findScroller(el);
  if (!scroller) return;

  const area = scroller.getBoundingClientRect();
  const top = Math.max(area.top, 0) + TOP_CLEARANCE_PX;
  const bottom = Math.min(area.bottom, window.innerHeight) - BOTTOM_CLEARANCE_PX;
  const field = (el.closest('.hau-field') ?? el).getBoundingClientRect();
  if (field.top >= top && field.bottom <= bottom) return;

  const free = bottom - top;
  let delta: number;
  if (field.height > free) {
    const visible = Math.min(field.bottom, bottom) - Math.max(field.top, top);
    if (visible >= Math.min(TALL_FIELD_MIN_VISIBLE_PX, free)) return;
    delta = field.top - top;
  } else {
    delta = field.top - top - (free - field.height) / 2;
  }
  scroller.scrollBy({ top: delta, behavior: 'smooth' });
}

/** Nearest vertically scrollable ancestor, crossing slots and shadow roots (`ion-content` scrolls inside its own). */
function findScroller(el: Element): Element | null {
  let node: Element | null = parentOf(el);
  while (node) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
    node = parentOf(node);
  }
  return null;
}

function parentOf(el: Element): Element | null {
  if (el.assignedSlot) return el.assignedSlot;
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}
