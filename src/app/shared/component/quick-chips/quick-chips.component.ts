import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { IonIcon, IonSpinner } from '@ionic/angular';

export interface QuickChip {
  id: string;
  label: string;
  /** Ionicon shown before the label. */
  icon?: string;
  /** Shows a spinner instead of the icon and disables the chip. */
  busy?: boolean;
}

/**
 * Row of small pill buttons for "fill this field for me" shortcuts
 * (Now / Today / Use my current location / Pick on map). Purely presentational: emits the chip id, the panel decides what it does.
 */
@Component({
  selector: 'app-quick-chips',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonIcon, IonSpinner],
  template: `
    <div class="qc">
      @for (c of chips; track c.id) {
        <button type="button" class="qc-chip" [disabled]="c.busy" (click)="chipClick.emit(c.id)">
          @if (c.busy) {
            <ion-spinner name="crescent"></ion-spinner>
          } @else if (c.icon) {
            <ion-icon [name]="c.icon"></ion-icon>
          }
          <span>{{ c.label }}</span>
        </button>
      }
    </div>
  `,
  styles: [
    `
      .qc {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .qc-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 32px;
        max-width: 100%;
        padding: 4px 12px;
        border: 0;
        border-radius: 999px;
        background: var(--hau-primary-soft);
        color: var(--hau-primary);
        font: inherit;
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        ion-icon {
          font-size: 1rem;
          flex: none;
        }
        span {
          min-width: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        ion-spinner {
          width: 14px;
          height: 14px;
        }
        &:disabled {
          opacity: 0.6;
          cursor: default;
        }
      }
    `,
  ],
})
export class QuickChipsComponent {
  @Input({ required: true }) chips: QuickChip[] = [];
  @Output() readonly chipClick = new EventEmitter<string>();
}
