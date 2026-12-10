import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { JournalAssistResult } from '../../models/journal-ai.model';
import { JournalArticleComponent } from '../journal-article/journal-article.component';

/**
 * The AI's proposal, shown before anything in the entry changes. A state of the composer page,
 * not an overlay: accept and dismiss are the shell header's buttons (the host registers them).
 */
@Component({
  selector: 'app-journal-ai-preview',
  templateUrl: './ai-preview.component.html',
  styleUrls: ['./ai-preview.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslocoPipe, ImageUrlPipe, JournalArticleComponent],
})
export class JournalAiPreviewComponent {
  @Input({ required: true }) result!: JournalAssistResult;
  @Input() cover: string | null = null;
  /** Whether corrections were asked for — decides if "nothing to fix" is worth saying. */
  @Input() corrected = false;
}
