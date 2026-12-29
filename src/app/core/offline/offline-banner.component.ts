import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { intlLocale } from '../../shared/utils/locale.util';
import { OfflineStore } from './offline-store.service';

/** Says that the data on screen is a saved copy. One instance, in the shell header. */
@Component({
  selector: 'app-offline-banner',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    @if (store.staleSince(); as savedAt) {
      <p class="offline-banner" role="status">{{ 'offline.savedData' | transloco: { time: format(savedAt) } }}</p>
    }
  `,
  // The login notice's look, over an opaque surface because content scrolls underneath the header.
  styles: `
    .offline-banner {
      margin: 0 12px 6px;
      padding: 8px 14px;
      font-size: 0.82rem;
      line-height: 1.5;
      color: var(--hau-text);
      background: linear-gradient(var(--hau-primary-soft), var(--hau-primary-soft)), var(--hau-surface);
      border-radius: var(--hau-radius-md);
    }
  `,
})
export class OfflineBannerComponent {
  readonly store = inject(OfflineStore);

  /** Time only for today, date and time otherwise. */
  format(savedAt: number): string {
    const saved = new Date(savedAt);
    const today = saved.toDateString() === new Date().toDateString();
    return saved.toLocaleString(intlLocale(), {
      ...(today ? {} : { day: 'numeric', month: 'short' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  }
}
