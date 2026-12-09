import { ChangeDetectionStrategy, Component, inject, Input, OnChanges, ViewEncapsulation } from '@angular/core';
import { NavController } from '@ionic/angular';
import { generateHTML } from '@tiptap/core';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import { DocNode, journalExtensions } from '../../content/journal-content';

const ENTRY_HREF = /^\/main\/blog\/(\d+)$/;

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Read-only rendering of a story (reader page and AI proposal preview). Photos open the app's
 * fullscreen viewer; links to other journal entries navigate inside the app.
 */
@Component({
  selector: 'app-journal-article',
  template: `<div class="journal-article" [innerHTML]="html" (click)="onClick($event)"></div>`,
  styleUrls: ['./journal-article.component.scss'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class JournalArticleComponent implements OnChanges {
  @Input() doc: Record<string, unknown> | DocNode | null = null;
  /** Shown when there is no rich document (old plain-text entries). */
  @Input() text = '';
  @Input() photoTitle = '';
  /** Off in previews, where leaving the page would lose the proposal. */
  @Input() followLinks = true;

  html = '';

  private readonly _navCtrl = inject(NavController);
  private readonly _photoViewer = inject(PhotoViewerService);

  ngOnChanges(): void {
    if (this.doc) {
      try {
        this.html = generateHTML(this.doc as Parameters<typeof generateHTML>[0], journalExtensions());
        return;
      } catch {
        // fall through to plain text
      }
    }
    this.html = this.text
      .split('\n\n')
      .filter(Boolean)
      .map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
      .join('');
  }

  onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    const container = event.currentTarget as HTMLElement;

    const link = target.closest('a');
    if (link) {
      const match = ENTRY_HREF.exec(link.getAttribute('href') ?? '');
      if (match || !this.followLinks) event.preventDefault();
      if (match && this.followLinks) {
        void this._navCtrl.navigateForward(`/main/blog/${match[1]}`, { animated: false });
      }
      return;
    }

    if (target.tagName !== 'IMG') return;
    const images = Array.from(container.querySelectorAll('img'));
    const urls = images.map(img => img.getAttribute('src') ?? '');
    const captions = images.map(img => img.closest('figure')?.querySelector('figcaption')?.textContent ?? '');
    this._photoViewer.open(urls, images.indexOf(target as HTMLImageElement), this.photoTitle || 'Photo', captions);
  }
}
