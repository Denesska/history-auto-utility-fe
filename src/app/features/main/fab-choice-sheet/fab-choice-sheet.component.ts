import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { addOutline } from 'ionicons/icons';
import { FabAction } from '@hau/core/fab-action.service';
import { OverlayBackDirective } from '@hau/core/navigation/overlay-back.directive';

/**
 * The shell "+" choice sheet: shown when a nav takeover and the page both have an action
 * (`FabActionService.choices`, takeover first). Looks like the app's other bottom action sheets.
 */
@Component({
  selector: 'app-fab-choice-sheet',
  imports: [IonIcon, TranslocoPipe, OverlayBackDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rms-backdrop" (click)="closed.emit()"></div>
    <div class="rms-sheet" role="dialog" appOverlayBack (overlayBackClose)="closed.emit()">
      <div class="rms-handle"></div>
      <p class="rms-title">{{ 'nav.fab.choose' | transloco }}</p>
      @for (action of choices(); track $index; let first = $first) {
        <button type="button" class="rms-item" (click)="chosen.emit(action)">
          <div class="rms-icon">
            <ion-icon [name]="(first && takeoverIcon()) || 'add-outline'"></ion-icon>
          </div>
          <div class="rms-label">
            {{ action.ariaLabelKey | transloco }}
            @if (action.description) {
              <span class="fcs-desc">{{ action.description }}</span>
            }
          </div>
        </button>
      }
      <button type="button" class="rms-cancel" (click)="closed.emit()">{{ 'common.cancel' | transloco }}</button>
    </div>
  `,
  styleUrls: [
    '../../../shared/component/reminder-mute-sheet/reminder-mute-sheet.component.scss',
    './fab-choice-sheet.component.scss',
  ],
})
export class FabChoiceSheetComponent {
  readonly choices = input.required<FabAction[]>();
  /** Icon of the first (takeover) row; the others show a plus. */
  readonly takeoverIcon = input<string>();
  readonly chosen = output<FabAction>();
  readonly closed = output<void>();

  constructor() {
    addIcons({ addOutline });
  }
}
