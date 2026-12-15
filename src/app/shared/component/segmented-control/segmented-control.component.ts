import { Component, ChangeDetectionStrategy, EventEmitter, Input, Output } from '@angular/core';
import { IonIcon } from '@ionic/angular';

export interface SegmentedOption {
  value: string;
  /** Already-translated label. */
  label: string;
  /** Optional ionicon name shown before the label (must be registered via addIcons by the host page). */
  icon?: string;
}

@Component({
  selector: 'app-segmented-control',
  templateUrl: './segmented-control.component.html',
  styleUrls: ['./segmented-control.component.scss'],
  imports: [IonIcon],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SegmentedControlComponent {
  @Input() options: SegmentedOption[] = [];
  @Input() value: string | null = null;
  @Input() ariaLabel: string | null = null;
  @Input() size: 'sm' | 'md' = 'md';
  /** 'accent': high-contrast look (bordered track, accent-filled selected segment, normal-colour labels, 44px tall). Default keeps the soft look. */
  @Input() tone: 'default' | 'accent' = 'default';
  @Output() valueChange = new EventEmitter<string>();

  select(option: SegmentedOption): void {
    if (option.value !== this.value) this.valueChange.emit(option.value);
  }

  /** Roving tabindex: the checked segment (or the first when none is) is the tab stop. */
  isTabStop(index: number): boolean {
    const checked = this.options.findIndex(o => o.value === this.value);
    return index === (checked < 0 ? 0 : checked);
  }

  onKeydown(event: KeyboardEvent, index: number): void {
    const n = this.options.length;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % n;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index - 1 + n) % n;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = n - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.select(this.options[next]);
    const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="radio"]');
    buttons?.[next]?.focus();
  }
}
