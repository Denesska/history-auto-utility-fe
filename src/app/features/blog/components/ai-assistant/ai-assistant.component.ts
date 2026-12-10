import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { IonIcon, IonSpinner, IonToggle } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { addIcons } from 'ionicons';
import { sparklesOutline } from 'ionicons/icons';
import { JournalAiAction, JournalQuota } from '../../models/journal-ai.model';

/**
 * The "AI assistant" box of the composer: a switch, then what the AI should do. Writing a whole
 * post is offered only for vehicle entries and is limited per day / week; the host runs the request.
 */
@Component({
  selector: 'app-journal-ai-assistant',
  templateUrl: './ai-assistant.component.html',
  styleUrls: ['./ai-assistant.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [IonIcon, IonSpinner, IonToggle, TranslocoPipe],
})
export class JournalAiAssistantComponent {
  @Input() isVehicle = false;
  @Input() quota: JournalQuota | null = null;
  @Input() busy = false;
  @Input() hasPhotos = false;
  @Input() hasText = false;
  /** Already translated. */
  @Input() error: string | null = null;

  @Output() readonly enabledChange = new EventEmitter<boolean>();
  @Output() readonly run = new EventEmitter<JournalAiAction[]>();

  enabled = false;
  private _correct = true;
  private _layout = true;
  private _generate = false;

  constructor() {
    addIcons({ sparklesOutline });
  }

  get generate(): boolean {
    return this.isVehicle && this._generate && !this.outOfGenerations;
  }
  /** Writing the post already corrects and lays out, so those two are implied. */
  get correct(): boolean {
    return this.generate || this._correct;
  }
  get layout(): boolean {
    return this.hasPhotos && (this.generate || this._layout);
  }
  get outOfGenerations(): boolean {
    return this.quota?.remaining === 0;
  }
  get dailyLeft(): number {
    return this.quota ? Math.max(0, this.quota.daily_limit - this.quota.daily_used) : 0;
  }
  get weeklyLeft(): number {
    return this.quota ? Math.max(0, this.quota.weekly_limit - this.quota.weekly_used) : 0;
  }

  get actions(): JournalAiAction[] {
    if (this.generate) return ['generate'];
    const actions: JournalAiAction[] = [];
    if (this.correct && this.hasText) actions.push('correct');
    if (this.layout) actions.push('layout');
    return actions;
  }

  toggle(enabled: boolean): void {
    this.enabled = enabled;
    this.enabledChange.emit(enabled);
  }

  set(option: 'correct' | 'layout' | 'generate', event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    if (option === 'correct') this._correct = checked;
    else if (option === 'layout') this._layout = checked;
    else this._generate = checked;
  }
}
