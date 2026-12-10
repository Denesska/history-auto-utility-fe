import { getSchema, NodeViewRenderer } from '@tiptap/core';
import type { Schema } from '@tiptap/pm/model';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { ImageUrlPipe } from '@hau/shared/pipes/image-url.pipe';

export interface DocNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: unknown[];
  content?: DocNode[];
}

const imageUrl = new ImageUrlPipe();

/** `left`/`right`: the text runs around the photo (on wide screens). */
export type PhotoLayout = 'left' | 'right' | 'full' | 'half';

export function photoLayout(value: unknown): PhotoLayout {
  return value === 'left' || value === 'right' || value === 'half' ? value : 'full';
}

/** How an image address is kept inside a document: our own uploads relative, so they work on every environment. */
export function toStoredSrc(url: string): string {
  const match = /\/uploads\/blog\/[^/?#]+$/.exec(url);
  return match ? match[0] : url;
}

/**
 * A photo inside the story: on the left or right with the text around it, centred, or half (two
 * halves sit side by side), with an optional caption (kept in the image's `title`).
 */
const JournalPhoto = Image.extend({
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      layout: { default: 'full', rendered: false },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure.hf-photo',
        getAttrs: (element: HTMLElement) => {
          const img = element.querySelector('img');
          if (!img) return false;
          return {
            src: toStoredSrc(img.getAttribute('src') ?? ''),
            alt: img.getAttribute('alt'),
            title: element.querySelector('figcaption')?.textContent || null,
            layout: photoLayout(/hf-photo--(\w+)/.exec(element.className)?.[1]),
          };
        },
      },
      { tag: 'img[src]:not([src^="data:"])' },
    ];
  },

  renderHTML({ node }) {
    const { src, alt, title, layout } = node.attrs;
    const img = ['img', { src: imageUrl.transform(src), alt: alt ?? '', loading: 'lazy' }];
    const figure = { class: `hf-photo hf-photo--${photoLayout(layout)}` };
    return title ? ['figure', figure, img, ['figcaption', {}, title]] : ['figure', figure, img];
  },
});

let schema: Schema | null = null;

/**
 * A document written the one way the editor writes it, without the empty lines at the end — so the
 * same story compares equal whether it came from the server or from the editor.
 */
export function canonicalDoc(doc: Record<string, unknown> | null): unknown {
  if (!doc) return null;
  try {
    schema ??= getSchema(journalExtensions());
    const json = schema.nodeFromJSON(doc).toJSON() as DocNode;
    const content = [...(json.content ?? [])];
    while (content.length && content[content.length - 1].type === 'paragraph' && !content[content.length - 1].content) {
      content.pop();
    }
    return content;
  } catch {
    return doc;
  }
}

/** The one schema the editor writes and the reader renders. */
export function journalExtensions(photoView?: NodeViewRenderer) {
  const photo = photoView ? JournalPhoto.extend({ addNodeView: () => photoView }) : JournalPhoto;
  return [
    StarterKit.configure({ link: false }),
    photo.configure({ allowBase64: false }),
    Link.configure({ openOnClick: false }),
  ];
}

function walk(node: DocNode, visit: (n: DocNode) => void): void {
  visit(node);
  node.content?.forEach(child => walk(child, visit));
}

export function docText(doc: DocNode | null | undefined): string {
  if (!doc) return '';
  const parts: string[] = [];
  walk(doc, node => {
    if (node.content?.some(c => c.type === 'text')) {
      parts.push(node.content.map(c => c.text ?? '').join(''));
    }
  });
  return parts.join('\n').trim();
}

export function docImageSources(doc: DocNode | null | undefined): string[] {
  const sources: string[] = [];
  if (!doc) return sources;
  walk(doc, node => {
    const src = node.attrs?.['src'];
    if (node.type === 'image' && typeof src === 'string') sources.push(toStoredSrc(src));
  });
  return sources;
}

/** Removes the given photos from the text (used when they are removed from the gallery). */
export function withoutDocImages(doc: DocNode, sources: Set<string>): DocNode {
  if (!doc.content) return doc;
  return {
    ...doc,
    content: doc.content
      .filter(n => !(n.type === 'image' && sources.has(toStoredSrc(String(n.attrs?.['src'] ?? '')))))
      .map(n => withoutDocImages(n, sources)),
  };
}

/** The document with each gallery photo showing its caption (`captions` is keyed by stored address). */
export function withDocCaptions(doc: DocNode, captions: Map<string, string>): DocNode {
  if (doc.type === 'image') {
    const caption = captions.get(toStoredSrc(String(doc.attrs?.['src'] ?? '')))?.trim();
    if (caption === undefined) return doc;
    return { ...doc, attrs: { ...doc.attrs, title: caption || null, alt: caption } };
  }
  return doc.content ? { ...doc, content: doc.content.map(n => withDocCaptions(n, captions)) } : doc;
}

/** Captions written on photos inside the text — entries saved before the gallery kept them. */
export function docCaptions(doc: DocNode | null | undefined): Map<string, string> {
  const captions = new Map<string, string>();
  if (!doc) return captions;
  walk(doc, node => {
    const title = node.attrs?.['title'];
    if (node.type === 'image' && typeof title === 'string' && title) {
      captions.set(toStoredSrc(String(node.attrs?.['src'] ?? '')), title);
    }
  });
  return captions;
}

/** A title for an entry saved without one: the first words of the text. */
export function titleFromText(text: string, max = 60): string {
  const line = text.split('\n').map(l => l.trim()).find(Boolean) ?? '';
  if (line.length <= max) return line.replace(/[.,;:]+$/, '');
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[.,;:]+$/, '')}…`;
}

export function readingMinutes(text: string): number {
  return Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200));
}
