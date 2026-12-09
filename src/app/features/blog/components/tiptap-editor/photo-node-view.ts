import type { NodeViewRendererProps } from '@tiptap/core';
import type { Node as ProseNode } from '@tiptap/pm/model';
import { NodeSelection, Transaction } from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';
import { PhotoLayout, photoLayout } from '../../content/journal-content';

export interface PhotoNodeViewOptions {
  labels: () => { remove: string; move: string };
  /** The photo was tapped: show it fullscreen. */
  open: (position: number) => void;
}

const imageUrl = new ImageUrlPipe();
/** How close to the top/bottom of the page a dragged photo starts scrolling it. */
const SCROLL_EDGE = 90;
const SCROLL_STEP = 14;
/** From this width the text can run around a photo (same breakpoint as the typography). */
const WIDE = '(min-width: 768px)';

/** Where the pointer wants the photo: a spot in the text, a side, and the line that shows both. */
interface Drop {
  position: number;
  layout: PhotoLayout;
  top: number;
  left: number;
  width: number;
}

/**
 * Puts back together a sentence that a photo had cut in two: the text before doesn't end it and the
 * text after carries on in lower case.
 */
export function rejoinSentence(tr: Transaction, position: number): void {
  const { nodeBefore, nodeAfter } = tr.doc.resolve(position);
  if (nodeBefore?.type.name !== 'paragraph' || nodeAfter?.type.name !== 'paragraph') return;
  const before = nodeBefore.textContent.trimEnd();
  const first = nodeAfter.textContent.trimStart().charAt(0);
  if (before && !/[.!?…:]$/.test(before) && first !== first.toUpperCase()) tr.join(position);
}

/**
 * A photo as it appears while writing: the same figure the reader sees, plus an × to take it out of
 * the text and a grip to move it. The grip uses pointer events because native drag and drop is
 * unreliable on touch screens (with a mouse the photo itself can also be dragged).
 */
export function photoNodeView(options: PhotoNodeViewOptions) {
  return ({ node, editor, getPos }: NodeViewRendererProps): NodeView => {
    const view = editor.view;
    const labels = options.labels();

    const dom = document.createElement('figure');
    const frame = document.createElement('span');
    frame.className = 'hf-photo-frame';
    const img = document.createElement('img');
    img.draggable = false;
    const caption = document.createElement('figcaption');

    const button = (className: string, label: string, text: string): HTMLButtonElement => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = className;
      element.title = label;
      element.setAttribute('aria-label', label);
      element.textContent = text;
      return element;
    };
    const remove = button('hf-photo-x', labels.remove, '×');
    const grip = button('hf-photo-grip', labels.move, '✥');
    frame.append(img, grip, remove);
    dom.append(frame, caption);

    const render = (current: ProseNode): void => {
      const { src, alt, title, layout } = current.attrs;
      dom.className = `hf-photo hf-photo--${photoLayout(layout)}`;
      img.src = imageUrl.transform(src);
      img.alt = alt ?? '';
      caption.textContent = title ?? '';
      caption.hidden = !title;
    };
    render(node);

    img.addEventListener('click', () => {
      const position = getPos();
      if (position === undefined) return;
      // No keyboard behind the fullscreen photo.
      (document.activeElement as HTMLElement | null)?.blur();
      options.open(position);
    });

    remove.addEventListener('click', () => {
      const position = getPos();
      const current = position === undefined ? null : view.state.doc.nodeAt(position);
      if (position === undefined || !current) return;
      const tr = view.state.tr.delete(position, position + current.nodeSize);
      rejoinSentence(tr, position);
      view.dispatch(tr);
    });

    // ── Moving ──────────────────────────────────────────────────────
    let target: Drop | null = null;
    let line: HTMLElement | null = null;

    /**
     * The spot closest to the pointer: the start of the line of text it is over (a paragraph is cut
     * there), otherwise the gap between two blocks.
     */
    const spotAt = (y: number): { position: number; top: number } => {
      let found: { position: number; top: number } | null = null;
      let bottom = view.dom.getBoundingClientRect().top;
      view.state.doc.forEach((child, offset) => {
        const element = view.nodeDOM(offset);
        // Photos beside the text overlap the paragraphs, so they don't mark a spot of their own.
        if (found || offset === getPos() || !(element instanceof HTMLElement)) return;
        if (getComputedStyle(element).float !== 'none') return;
        const rect = element.getBoundingClientRect();
        bottom = rect.bottom;
        if (y >= rect.bottom) return;
        if (child.type.name === 'paragraph' && y > rect.top) {
          const hit = view.posAtCoords({ left: rect.left + 2, top: y })?.pos;
          if (hit !== undefined && hit > offset + 1 && hit < offset + child.nodeSize - 1) {
            found = { position: hit, top: view.coordsAtPos(hit, 1).top };
            return;
          }
        }
        if (y < rect.top + rect.height / 2) found = { position: offset, top: rect.top };
      });
      return found ?? { position: view.state.doc.content.size, top: bottom };
    };

    /** On a wide screen the side of the page decides which side the photo takes. */
    const dropAt = (x: number, y: number): Drop => {
      const spot = spotAt(y);
      const bounds = view.dom.getBoundingClientRect();
      const position = getPos();
      const current = photoLayout(position === undefined ? null : view.state.doc.nodeAt(position)?.attrs['layout']);
      const whole = { ...spot, layout: current, left: bounds.left, width: bounds.width };
      if (!window.matchMedia(WIDE).matches) return whole;
      const across = (x - bounds.left) / bounds.width;
      const side = bounds.width * 0.42;
      if (across < 0.4) return { ...whole, layout: 'left', width: side };
      if (across > 0.6) return { ...whole, layout: 'right', left: bounds.right - side, width: side };
      return { ...whole, layout: current === 'half' ? 'half' : 'full' };
    };

    const drag = (event: PointerEvent): void => {
      target = dropAt(event.clientX, event.clientY);
      line!.style.top = `${target.top - 2}px`;
      line!.style.left = `${target.left}px`;
      line!.style.width = `${target.width}px`;

      const page = view.dom.closest('ion-content');
      if (!page) return;
      const area = page.getBoundingClientRect();
      if (event.clientY < area.top + SCROLL_EDGE) void page.scrollByPoint(0, -SCROLL_STEP, 0);
      else if (event.clientY > area.bottom - SCROLL_EDGE) void page.scrollByPoint(0, SCROLL_STEP, 0);
    };

    const stop = (): void => {
      grip.removeEventListener('pointermove', drag);
      line?.remove();
      line = null;
      dom.classList.remove('hf-photo--moving');
    };

    grip.addEventListener('pointerdown', event => {
      event.preventDefault();
      grip.setPointerCapture(event.pointerId);
      target = null;
      line = document.createElement('div');
      line.className = 'hf-drop-line';
      document.body.appendChild(line);
      dom.classList.add('hf-photo--moving');
      grip.addEventListener('pointermove', drag);
    });

    grip.addEventListener('pointercancel', stop);

    grip.addEventListener('pointerup', () => {
      stop();
      const position = getPos();
      const current = position === undefined ? null : view.state.doc.nodeAt(position);
      if (!target || position === undefined || !current) return;
      const moved = current.type.create({ ...current.attrs, layout: target.layout });
      const end = position + current.nodeSize;

      // Same spot: only the side may have changed.
      if (target.position >= position && target.position <= end) {
        if (target.layout === current.attrs['layout']) return;
        const tr = view.state.tr.setNodeMarkup(position, undefined, moved.attrs);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, position)));
        return;
      }

      const tr = view.state.tr.delete(position, end);
      let to = tr.mapping.map(target.position);
      if (tr.doc.resolve(to).parent.isTextblock) {
        tr.split(to);
        to += 1;
      }
      tr.insert(to, moved);
      tr.setSelection(NodeSelection.create(tr.doc, to));
      rejoinSentence(tr, tr.mapping.map(end));
      view.dispatch(tr);
    });

    return {
      dom,
      update: next => {
        if (next.type !== node.type) return false;
        render(next);
        return true;
      },
      stopEvent: event => remove.contains(event.target as Node) || grip.contains(event.target as Node),
      ignoreMutation: () => true,
      destroy: stop,
    };
  };
}
