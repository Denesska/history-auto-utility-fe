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
import { journalExtensions, toStoredSrc } from '../../content/journal-content';

export interface SelectedPhoto {
  layout: 'full' | 'half';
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
        ...journalExtensions(),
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
  /**
   * Puts a gallery photo into the story: after the block the cursor is in, or at the end when the
   * cursor was never placed. The cursor moves below it, so typing on doesn't replace the photo.
   */
  insertPhoto(url: string): void {
    const editor = this.editor;
    if (!editor) return;
    const { doc, selection } = editor.state;
    const { $to } = selection;
    const position = !this._cursorPlaced ? doc.content.size : $to.depth > 0 ? $to.after(1) : $to.pos;
    editor
      .chain()
      .insertContentAt(position, [{ type: 'image', attrs: { src: toStoredSrc(url), alt: '' } }, { type: 'paragraph' }])
      .command(({ tr }) => {
        // The new empty paragraph sits right after the one-position-wide photo.
        const after = Math.min(tr.mapping.map(position, -1) + 1, tr.doc.content.size);
        tr.setSelection(Selection.near(tr.doc.resolve(after), 1));
        return true;
      })
      .run();
    this._cursorPlaced = true;
  }

  setPhotoLayout(layout: 'full' | 'half'): void {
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
      this.selectedPhoto = { layout: selection.node.attrs['layout'] === 'half' ? 'half' : 'full' };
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

    const coords = { left: event.clientX, top: event.clientY };
    const pos =
      this.editor.view.posAtCoords(coords)?.pos ??
      this.editor.state.selection.to;
    this.editor
      .chain()
      .focus()
      .insertContentAt(pos, { type: 'image', attrs: { src: toStoredSrc(url), alt: '' } })
      .run();
    this.photoDropped.emit();
  }

  isActive(type: string, attrs?: Record<string, unknown>): boolean {
    return this.editor?.isActive(type, attrs) ?? false;
  }
}
