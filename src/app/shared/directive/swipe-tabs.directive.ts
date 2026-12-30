import { Directive, ElementRef, inject, input, NgZone, OnDestroy, output } from '@angular/core';

/** Shorter than this (px) is a tap or a shaky scroll. */
const MIN_DISTANCE = 60;
/** The finger must move at least this many times more sideways than up or down. */
const MIN_RATIO = 2;
const MAX_DURATION_MS = 700;
/** Screen edges belong to the system "back" gesture. */
const EDGE = 24;

/**
 * Touch swipe across a page with tabs: finger to the left = `next`, to the right = `prev`.
 * Ignored on anything that moves sideways itself: rows with swipe actions, horizontal scrollers, fields.
 */
@Directive({ selector: '[appSwipeTabs]', standalone: true })
export class SwipeTabsDirective implements OnDestroy {
  /** false = the gesture is off (a panel is open, there is only one tab). */
  readonly appSwipeTabs = input.required<boolean>();
  readonly swipeTab = output<'next' | 'prev'>();

  private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly _zone = inject(NgZone);
  private readonly _abort = new AbortController();
  private _start: { x: number; y: number; at: number } | null = null;

  constructor() {
    const options = { passive: true, signal: this._abort.signal };
    this._zone.runOutsideAngular(() => {
      this._host.addEventListener('touchstart', e => this._onStart(e), options);
      this._host.addEventListener('touchend', e => this._onEnd(e), options);
      this._host.addEventListener('touchcancel', () => (this._start = null), options);
    });
  }

  ngOnDestroy(): void {
    this._abort.abort();
  }

  private _onStart(event: TouchEvent): void {
    this._start = null;
    if (!this.appSwipeTabs() || event.touches.length !== 1) return;
    const { clientX: x, clientY: y } = event.touches[0];
    if (x < EDGE || x > window.innerWidth - EDGE || this._movesSideways(event.target)) return;
    this._start = { x, y, at: event.timeStamp };
  }

  private _onEnd(event: TouchEvent): void {
    const start = this._start;
    this._start = null;
    if (!start || !this.appSwipeTabs() || event.timeStamp - start.at > MAX_DURATION_MS) return;
    const { clientX, clientY } = event.changedTouches[0];
    const dx = clientX - start.x;
    if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < MIN_RATIO * Math.abs(clientY - start.y)) return;
    this._zone.run(() => this.swipeTab.emit(dx < 0 ? 'next' : 'prev'));
  }

  private _movesSideways(target: EventTarget | null): boolean {
    for (let el = target as HTMLElement | null; el && el !== this._host; el = el.parentElement) {
      if (el.matches('input, textarea, select, [contenteditable="true"]')) return true;
      if (el.matches('ion-item-sliding') && !(el as HTMLElement & { disabled?: boolean }).disabled) return true;
      if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
    }
    return false;
  }
}
