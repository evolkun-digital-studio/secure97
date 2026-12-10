import { DOMSerializer, type Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";

// Helpers that let AI tools work on part of the document without replacing the whole article.

export type Captured = {
  from: number;
  to: number;
  html: string; // the selection (or block) as HTML, sent to the model
  text: string; // plain text, used to make sure the range hasn't changed before replacing
  inline: boolean; // part of a single paragraph: replace inline, don't create new blocks
  before: string;
  after: string;
};

const sliceHtml = (editor: Editor, from: number, to: number) => {
  const div = document.createElement("div");
  div.appendChild(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.state.doc.slice(from, to).content));
  return div.innerHTML;
};

/**
 * The current selection, or (when nothing is selected, or `block` is set) the whole block the
 * cursor is in. Returns null if there's nothing usable.
 */
export function captureSelection(editor: Editor, block = false): Captured | null {
  const { state } = editor;
  const sel = state.selection;
  let from = sel.from;
  let to = sel.to;
  let inline = false;
  if (sel.empty || block) {
    // expand to the enclosing textblock (paragraph, heading, list item paragraph)
    const $f = state.doc.resolve(from);
    let depth = $f.depth;
    while (depth > 0 && !$f.node(depth).isTextblock) depth--;
    if (depth === 0) return null;
    // list items: take the whole <li>
    const liDepth = [...Array($f.depth + 1).keys()].reverse().find((d) => $f.node(d).type.name === "listItem");
    const d = liDepth ?? depth;
    from = $f.before(d);
    to = $f.after(d);
  } else {
    const $f = state.doc.resolve(from);
    const $t = state.doc.resolve(to);
    inline = $f.sameParent($t) && $f.parent.isTextblock && !($f.parentOffset === 0 && $t.parentOffset === $t.parent.content.size);
    if (!inline) {
      // round a multi-block selection out to whole blocks so structure survives
      from = $f.before(Math.max(1, $f.depth));
      to = $t.after(Math.max(1, $t.depth));
    }
  }
  const text = state.doc.textBetween(from, to, "\n", " ");
  if (!text.trim()) return null;
  const html = inline ? sliceHtml(editor, from, to).replace(/^<p>|<\/p>$/g, "") : sliceHtml(editor, from, to);
  const before = state.doc.textBetween(Math.max(0, from - 600), from, "\n", " ").slice(-600);
  const after = state.doc.textBetween(to, Math.min(state.doc.content.size, to + 600), "\n", " ").slice(0, 600);
  return { from, to, html, text, inline, before, after };
}

/** Replaces a captured range with new HTML, if the text there is still the same. */
export function replaceCaptured(editor: Editor, c: Captured, html: string): boolean {
  const size = editor.state.doc.content.size;
  if (c.to > size || editor.state.doc.textBetween(c.from, c.to, "\n", " ") !== c.text) return false;
  const content = c.inline ? html.replace(/^\s*<p>([\s\S]*)<\/p>\s*$/i, "$1").replace(/<\/p>\s*<p>/gi, " ") : html;
  editor.chain().focus().insertContentAt({ from: c.from, to: c.to }, content, { updateSelection: true }).run();
  return true;
}

/** Finds the textblock containing `snippet` (start of a paragraph's text) and selects + scrolls to it. */
export function selectText(editor: Editor, snippet: string): boolean {
  const needle = snippet.replace(/\s+/g, " ").trim().slice(0, 80).toLowerCase();
  if (!needle) return false;
  let found: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (found) return false;
    if (node.isTextblock && node.textContent.replace(/\s+/g, " ").toLowerCase().includes(needle)) {
      found = { from: pos + 1, to: pos + 1 + node.content.size };
      return false;
    }
  });
  if (!found) return false;
  const f = found as { from: number; to: number };
  editor.chain().focus().setTextSelection(f).scrollIntoView().run();
  return true;
}

/** Adds a link on the first unlinked occurrence of `phrase`. */
export function linkPhrase(editor: Editor, phrase: string, href: string): boolean {
  const needle = phrase.toLowerCase();
  let hit: { from: number; to: number } | null = null;
  editor.state.doc.descendants((node, pos) => {
    if (hit) return false;
    if (node.isText && node.text && !node.marks.some((m) => m.type.name === "link")) {
      const i = node.text.toLowerCase().indexOf(needle);
      if (i >= 0) hit = { from: pos + i, to: pos + i + phrase.length };
    }
  });
  if (!hit) return false;
  const h = hit as { from: number; to: number };
  editor.chain().focus().setTextSelection(h).setLink({ href }).run();
  return true;
}

export type DocImage = { pos: number; type: "image" | "figure"; src: string; alt: string; title: string; decorative: boolean; caption: string; near: string };

/** Every image in the document with nearby text (for alt-text context). */
export function listImages(editor: Editor): DocImage[] {
  const out: DocImage[] = [];
  const doc = editor.state.doc;
  doc.descendants((node: PMNode, pos: number) => {
    if (node.type.name === "image" || node.type.name === "figure") {
      const near = `${doc.textBetween(Math.max(0, pos - 400), pos, " ", " ").slice(-400)} … ${doc.textBetween(pos + node.nodeSize, Math.min(doc.content.size, pos + node.nodeSize + 300), " ", " ")}`;
      out.push({
        pos,
        type: node.type.name as "image" | "figure",
        src: node.attrs.src,
        alt: node.attrs.alt ?? "",
        title: node.attrs.title ?? "",
        decorative: !!node.attrs.decorative,
        caption: node.type.name === "figure" ? node.textContent : "",
        near: near.trim(),
      });
      return false;
    }
  });
  return out;
}

/** Updates an image/figure node's attributes (alt, title, decorative). */
export function setImageAttrs(editor: Editor, pos: number, attrs: Partial<{ alt: string; title: string | null; decorative: boolean }>) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node || (node.type.name !== "image" && node.type.name !== "figure")) return false;
  const next = { ...node.attrs, ...attrs };
  if (node.type.name === "image") delete (next as Record<string, unknown>).decorative;
  editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, next));
  return true;
}

/** Sets a figure's caption text (plain text). Images without a figure are converted to one. */
export function setImageCaption(editor: Editor, pos: number, caption: string) {
  const node = editor.state.doc.nodeAt(pos);
  if (!node) return false;
  const schema = editor.schema;
  const figure = schema.nodes.figure.create(
    { src: node.attrs.src, alt: node.attrs.alt, title: node.attrs.title ?? null, decorative: !!node.attrs.decorative },
    node.type.name === "figure" && node.textContent === caption ? node.content : caption ? schema.text(caption) : undefined,
  );
  editor.view.dispatch(editor.state.tr.replaceWith(pos, pos + node.nodeSize, figure));
  return true;
}

/** Applies heading changes by index (document order). */
export function applyHeadingChanges(editor: Editor, changes: { index: number; level: 2 | 3; text: string }[]) {
  const positions: { pos: number; node: PMNode }[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === "heading") positions.push({ pos, node });
  });
  let tr = editor.state.tr;
  // apply from the end so earlier positions stay valid
  for (const c of [...changes].sort((a, b) => b.index - a.index)) {
    const h = positions[c.index];
    if (!h) continue;
    const heading = editor.schema.nodes.heading.create({ ...h.node.attrs, level: c.level }, c.text ? editor.schema.text(c.text) : undefined);
    tr = tr.replaceWith(h.pos, h.pos + h.node.nodeSize, heading);
  }
  editor.view.dispatch(tr);
}

export const placeCursorAtEnd = (editor: Editor) => {
  const end = editor.state.doc.content.size;
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(end))));
};
