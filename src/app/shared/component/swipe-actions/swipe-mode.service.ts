import { Injectable, signal } from '@angular/core';

/** Narrow + touch screens use swipe; everything else shows the action buttons inline. */
const SWIPE_QUERY = '(max-width: 599.98px) and (any-pointer: coarse)';

@Injectable({ providedIn: 'root' })
export class SwipeModeService {
  /** True when rows should be swiped; false when actions are shown as visible buttons. */
  readonly swipe = signal(false);

  constructor() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(SWIPE_QUERY);
    this.swipe.set(mq.matches);
    mq.addEventListener('change', (e) => this.swipe.set(e.matches));
  }
}
