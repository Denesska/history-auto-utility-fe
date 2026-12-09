import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  forwardRef,
  inject,
  Input,
  NgZone,
  OnDestroy,
  Output,
  ViewChild,
  ViewEncapsulation,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowRedoOutline,
  arrowUndoOutline,
  linkOutline,
  listCircleOutline,
  listOutline,
  trashOutline,
} from 'ionicons/icons';
import { Editor } from '@tiptap/core';
import { NodeSelection, Selection } from '@tiptap/pm/state';
import Placeholder from '@tiptap/extension-placeholder';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { PhotoViewerService } from '@hau/shared/component/photo-lightbox/photo-viewer.service';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { journalExtensions, PhotoLayout, photoLayout, toStoredSrc } from '../../content/journal-content';
import { photoNodeView } from './photo-node-view';

export interface SelectedPhoto {
  layout: PhotoLayout;
}

/**
 * The story editor. On a phone the toolbar keeps the essentials; from 1024px up it adds
 * undo/redo, more block styles, links, and size controls for the selected photo. Photo captions
 * are written next to the gallery; the host pushes them in with `setCaptions`.
 */
@Component({
  selector: 'app-tiptap-editor',
  templateUrl: './tiptap-editor.component.html',
  styleUrls: ['./tiptap-editor.component.scss'],
  encapsulation: ViewEncapsulation.None,
  imports: [IonIcon, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TiptapEditorComponent),
      multi: true,
    },
  ],
})
export class TiptapEditorComponent
  implements AfterViewInit, OnDestroy, ControlValueAccessor
{
  @ViewChild('editorContainer') editorContainer!: ElementRef<HTMLDivElement>;

  @Input() placeholder = '';
  /** A photo was dragged into the text. */
  @Output() readonly photoDropped = new EventEmitter<void>();

  private editor?: Editor;
  private pendingValue: unknown = null;
  private _settingValue = false;
  /** Whether the user has put the cursor in the story since it was loaded. */
  private _cursorPlaced = false;
  private readonly _cdr = inject(ChangeDetectorRef);
  private readonly _photoViewer = inject(PhotoViewerService);

  isDraggingPhotoOver = false;
  selectedPhoto: SelectedPhoto | null = null;

  private onChange: (val: unknown) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(
    private zone: NgZone,
    private readonly _transloco: TranslocoService,
  ) {
    addIcons({
      arrowRedoOutline,
      arrowUndoOutline,
      linkOutline,
      listCircleOutline,
      listOutline,
      trashOutline,
    });
  }

  ngAfterViewInit(): void {
    this.editor = new Editor({
      element: this.editorContainer.nativeElement,
      extensions: [
        ...journalExtensions(
          photoNodeView({
            labels: () => ({
              remove: this._transloco.translate('blog.editor.photoRemove'),
              move: this._transloco.translate('blog.editor.photoMove'),
            }),
            open: position => this.zone.run(() => this._openPhoto(position)),
          }),
        ),
        Placeholder.configure({ placeholder: this.placeholder }),
      ],
      onUpdate: ({ editor }) => {
        if (this._settingValue) return;
        this.zone.run(() => this.onChange(editor.getJSON()));
      },
      // Fires on every cursor move too — keeps the toolbar's active states and the photo bar honest.
      onTransaction: () => {
        if (this._settingValue) return;
        this.zone.run(() => this._readSelection());
      },
      onFocus: () => {
        this._cursorPlaced = true;
      },
      onBlur: () => {
        this.zone.run(() => this.onTouched());
      },
    });

    if (this.pendingValue) {
      this._setContent(this.pendingValue);
      this.pendingValue = null;
    }
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }

  // ── ControlValueAccessor ────────────────────────────────────────────
  writeValue(value: unknown): void {
    if (this.editor) this._setContent(value);
    else this.pendingValue = value;
  }

  registerOnChange(fn: (val: unknown) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.editor?.setEditable(!isDisabled);
  }

  private _setContent(value: unknown): void {
    if (!this.editor) return;
    this._settingValue = true;
    try {
      if (value) this.editor.commands.setContent(value as object);
      else this.editor.commands.clearContent();
    } finally {
      this._settingValue = false;
    }
    this._cursorPlaced = false;
    this.selectedPhoto = null;
    this._cdr.markForCheck();
  }

  // ── Toolbar actions ─────────────────────────────────────────────────
  undo(): void {
    this.editor?.chain().focus().undo().run();
  }
  redo(): void {
    this.editor?.chain().focus().redo().run();
  }
  toggleBold(): void {
    this.editor?.chain().focus().toggleBold().run();
  }
  toggleItalic(): void {
    this.editor?.chain().focus().toggleItalic().run();
  }
  setHeading(level: 2 | 3): void {
    this.editor?.chain().focus().toggleHeading({ level }).run();
  }
  toggleBulletList(): void {
    this.editor?.chain().focus().toggleBulletList().run();
  }
  toggleOrderedList(): void {
    this.editor?.chain().focus().toggleOrderedList().run();
  }
  toggleBlockquote(): void {
    this.editor?.chain().focus().toggleBlockquote().run();
  }

  setLink(): void {
    const prev = this.editor?.getAttributes('link')['href'] as
      string | undefined;
    const url = window.prompt(
      this._transloco.translate('blog.editor.linkPrompt'),
      prev ?? '',
    );
    if (url === null) return;
    if (url === '') {
      this.editor?.chain().focus().extendMarkRange('link').unsetLink().run();
    } else {
      this.editor
        ?.chain()
        .focus()
        .extendMarkRange('link')
        .setLink({ href: url })
        .run();
    }
  }

  // ── Photos ──────────────────────────────────────────────────────────
  /** Takes every copy of a photo out of the story, with the empty line that was added under it. */
  removePhoto(url: string): void {
    const editor = this.editor;
    if (!editor) return;
    const src = toStoredSrc(url);
    const { tr, doc } = editor.state;
    const ranges: [number, number][] = [];
    doc.descendants((node, position) => {
      if (node.type.name !== 'image' || toStoredSrc(node.attrs['src']) !== src) return;
      let end = position + node.nodeSize;
      const next = doc.resolve(end).nodeAfter;
      if (next?.type.name === 'paragraph' && next.content.size === 0) end += next.nodeSize;
      ranges.push([position, end]);
    });
    // From the end, so the earlier positions stay valid.
    ranges.reverse().forEach(([from, to]) => tr.delete(from, to));
    if (tr.docChanged) editor.view.dispatch(tr);
  }

  /**
   * Puts a gallery photo where the cursor is, splitting the paragraph if it is in the middle of one,
   * or at the end when the cursor was never placed. The cursor moves below the photo, so typing on
   * doesn't replace it.
   */
  insertPhoto(url: string): void {
    const editor = this.editor;
    if (!editor) return;
    const { doc, selection } = editor.state;
    const isEmptyLine = (node: typeof doc | null) => node?.type.name === 'paragraph' && node.content.size === 0;

    let position = doc.content.size;
    if (this._cursorPlaced) {
      const { $to } = selection;
      if ($to.depth === 0) position = $to.pos;
      else if ($to.depth === 1 && $to.parent.type.name === 'paragraph' && $to.parent.content.size > 0) {
        if ($to.parentOffset === 0) position = $to.before(1);
        else if ($to.parentOffset === $to.parent.content.size) position = $to.after(1);
        else {
          // A tap often lands inside a word: cut after the word, never through it.
          const rest = $to.parent.textBetween($to.parentOffset, $to.parent.content.size, ' ', ' ');
          const insideWord = /\S$/.test($to.parent.textBetween(0, $to.parentOffset, ' ', ' '));
          position = $to.pos + (insideWord ? /^\S*/.exec(rest)![0].length : 0);
          if (position === $to.end()) position = $to.after(1);
        }
      } else if ($to.depth === 1 && isEmptyLine($to.parent)) position = $to.before(1);
      // Lists and quotes are not cut in two: the photo goes under them.
      else position = $to.after(1);
    } else if (isEmptyLine(doc.lastChild)) {
      position -= doc.lastChild!.nodeSize;
    }

    const image = editor.schema.nodes['image'].create({ src: toStoredSrc(url), alt: '', layout: 'right' });
    const tr = editor.state.tr.replaceRangeWith(position, position, image);
    let after = position;
    tr.doc.descendants((node, at) => {
      if (node.type === image.type && node.attrs['src'] === image.attrs['src']) after = at + node.nodeSize;
    });
    // Somewhere to keep writing, unless there is already a line under the photo.
    if (!tr.doc.resolve(after).nodeAfter?.isTextblock) {
      tr.insert(after, editor.schema.nodes['paragraph'].create());
    }
    tr.setSelection(Selection.near(tr.doc.resolve(after), 1));
    editor.view.dispatch(tr);
    this._cursorPlaced = true;
  }

  private _openPhoto(position: number): void {
    const urls: string[] = [];
    const captions: string[] = [];
    let index = 0;
    this.editor?.state.doc.descendants((node, at) => {
      if (node.type.name !== 'image') return;
      if (at === position) index = urls.length;
      urls.push(new ImageUrlPipe().transform(node.attrs['src']));
      captions.push(node.attrs['title'] ?? '');
    });
    this._photoViewer.open(urls, index, 'Photo', captions);
  }

  setPhotoLayout(layout: PhotoLayout): void {
    this._updatePhoto({ layout });
  }

  /** Shows the gallery's captions on the photos in the text, without touching cursor or undo history. */
  setCaptions(captions: Map<string, string>): void {
    const editor = this.editor;
    if (!editor) return;
    const { tr, doc } = editor.state;
    doc.descendants((node, position) => {
      if (node.type.name !== 'image') return;
      const caption = captions.get(toStoredSrc(node.attrs['src']))?.trim();
      if (caption === undefined || (node.attrs['title'] ?? '') === caption) return;
      tr.setNodeMarkup(position, undefined, { ...node.attrs, title: caption || null, alt: caption });
    });
    if (!tr.docChanged) return;
    // `setNodeMarkup` keeps positions, so a selected photo stays selected.
    if (editor.state.selection instanceof NodeSelection) {
      tr.setSelection(NodeSelection.create(tr.doc, editor.state.selection.from));
    }
    editor.view.dispatch(tr.setMeta('addToHistory', false));
  }

  removeSelectedPhoto(): void {
    this.editor?.chain().focus().deleteSelection().run();
  }

  private _updatePhoto(attrs: Record<string, unknown>): void {
    const editor = this.editor;
    if (!editor) return;
    const { selection } = editor.state;
    if (!(selection instanceof NodeSelection) || selection.node.type.name !== 'image') return;
    // Directly on the transaction, keeping the photo selected and the caption input focused.
    const tr = editor.state.tr.setNodeMarkup(selection.from, undefined, { ...selection.node.attrs, ...attrs });
    tr.setSelection(NodeSelection.create(tr.doc, selection.from));
    editor.view.dispatch(tr);
  }

  private _readSelection(): void {
    const selection = this.editor?.state.selection;
    if (selection instanceof NodeSelection && selection.node.type.name === 'image') {
      this.selectedPhoto = { layout: photoLayout(selection.node.attrs['layout']) };
    } else {
      this.selectedPhoto = null;
    }
    this._cdr.markForCheck();
  }

  // ── Drop a photo from app-photo-picker into the content ──────────────
  onPhotoDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('text/uri-list')) return;
    event.preventDefault();
    this.isDraggingPhotoOver = true;
  }

  onPhotoDragLeave(): void {
    this.isDraggingPhotoOver = false;
  }

  onPhotoDrop(event: DragEvent): void {
    const url = event.dataTransfer?.getData('text/uri-list');
    this.isDraggingPhotoOver = false;
    // Photos moved inside the text are handled by the editor itself.
    if (!url || !this.editor || this.editor.view.dragging) return;
    event.preventDefault();
    event.stopPropagation();

    // A photo is in the story once: dragging it again moves it.
    this.removePhoto(url);
    const coords = { left: event.clientX, top: event.clientY };
    const pos =
      this.editor.view.posAtCoords(coords)?.pos ??
      this.editor.state.selection.to;
    this.editor
      .chain()
      .focus()
      .insertContentAt(pos, { type: 'image', attrs: { src: toStoredSrc(url), alt: '', layout: 'right' } })
      .run();
    this.photoDropped.emit();
  }

  isActive(type: string, attrs?: Record<string, unknown>): boolean {
    return this.editor?.isActive(type, attrs) ?? false;
  }
}
