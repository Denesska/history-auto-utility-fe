import { LocalDatePipe } from '@hau/shared/pipes/local-date.pipe';
import { DecimalPipe } from '@angular/common';
import {
  Component,
  EventEmitter,
  Input,
  Output,
  ChangeDetectionStrategy,
} from '@angular/core';
import { IonIcon, IonItem } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';
import { BlogEntryDto } from '@hau/autogenapi/models';
import { ViewMode } from '@hau/core/view-mode.service';
import {
  SwipeAction,
  SwipeActionsComponent,
} from '@hau/shared/component/swipe-actions/swipe-actions.component';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { carGradient, VEHICLE_ENTRY_CATEGORY_LABELS } from '../models/blog.model';
import { readingMinutes } from '../content/journal-content';
import { addIcons } from 'ionicons';
import {
  bookOutline,
  createOutline,
  trashOutline,
  bookmark,
  bookmarkOutline,
  carOutline, copyOutline, eyeOffOutline,
} from 'ionicons/icons';

@Component({
  selector: 'app-blog-entry-item',
  imports: [
    LocalDatePipe,
    DecimalPipe,
    IonIcon,
    IonItem,
    TranslocoPipe,
    ImageUrlPipe,
    SwipeActionsComponent,
  ],
  templateUrl: './blog-entry-item.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './blog-entry-item.component.scss',
})
export class BlogEntryItemComponent {
  @Input({ required: true }) entry!: BlogEntryDto;
  @Input() mode: ViewMode = 'cards';
  /** The large card that opens the page. */
  @Input() featured = false;
  /** Position in its series, when it belongs to one. */
  @Input() partNumber: number | null = null;
  /** Read-only card (shown outside the Journal list): no buttons, no swipe. */
  @Input() preview = false;
  /** A copy is being made: its button is off. */
  @Input() copying = false;
  @Output() action = new EventEmitter<'view' | 'edit' | 'delete' | 'pin' | 'copy' | 'hide'>();
  readonly categoryLabels = VEHICLE_ENTRY_CATEGORY_LABELS;
  get thumb(): string | null {
    return this.entry.cover_image_url ?? this.entry.images[0]?.url ?? null;
  }
  get minutes(): number {
    return readingMinutes(this.entry.content);
  }
  get placeholder(): string {
    return this.entry.car_id != null
      ? carGradient(this.entry.car_id)
      : (this.entry.cover_gradient ?? 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)');
  }
  onSwipeAction(action: SwipeAction): void {
    if (action !== 'renew' && action !== 'download') this.action.emit(action);
  }
  constructor() {
    addIcons({ copyOutline, eyeOffOutline, bookOutline, carOutline, createOutline, trashOutline, bookmark, bookmarkOutline });
  }
}
