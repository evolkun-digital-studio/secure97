import { Extension, mergeAttributes, Node, type Editor } from "@tiptap/react";

/** Tip / Note / Warning box: <div data-callout="tip">…blocks…</div> */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      type: {
        default: "note",
        parseHTML: (el) => el.getAttribute("data-callout") ?? "note",
        renderHTML: (a) => ({ "data-callout": a.type }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes), 0];
  },
});

/** Image beside text: <div data-media-text data-side="left"><img><div data-mt-body>…</div></div> */
export const MediaText = Node.create({
  name: "mediaText",
  group: "block",
  content: "block+",
  defining: true,
  isolating: true,
  addAttributes() {
    return {
      src: { default: "", renderHTML: () => ({}) },
      alt: { default: "", renderHTML: () => ({}) },
      side: { default: "left", parseHTML: (el) => el.getAttribute("data-side") ?? "left", renderHTML: (a) => ({ "data-side": a.side }) },
    };
  },
  parseHTML() {
    return [
      {
        tag: "div[data-media-text]",
        contentElement: "div[data-mt-body]",
        getAttrs: (el) => {
          const img = (el as HTMLElement).querySelector("img");
          return { src: img?.getAttribute("src") ?? "", alt: img?.getAttribute("alt") ?? "", side: (el as HTMLElement).getAttribute("data-side") ?? "left" };
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-media-text": "" }), ["img", { src: node.attrs.src, alt: node.attrs.alt }], ["div", { "data-mt-body": "" }, 0]];
  },
});

const INDENT_TYPES = ["paragraph", "heading"];
const MAX_INDENT = 6;

/** Paragraph/heading indent (margin-left in 2em steps). Lists use sink/lift instead. */
export const Indent = Extension.create({
  name: "indent",
  priority: 50, // run after list and table Tab handling
  addGlobalAttributes() {
    return [
      {
        types: INDENT_TYPES,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => {
              const m = /margin-left:\s*([\d.]+)em/.exec(el.getAttribute("style") ?? "");
              return m ? Math.min(MAX_INDENT, Math.round(Number(m[1]) / 2)) : 0;
            },
            renderHTML: (a) => (a.indent ? { style: `margin-left: ${a.indent * 2}em` } : {}),
          },
        },
      },
    ];
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => changeIndent(this.editor, 1),
      "Shift-Tab": () => changeIndent(this.editor, -1),
    };
  },
});

export function changeIndent(editor: Editor, dir: 1 | -1): boolean {
  if (editor.isActive("listItem")) {
    return dir === 1 ? editor.chain().focus().sinkListItem("listItem").run() : editor.chain().focus().liftListItem("listItem").run();
  }
  const { state, view } = editor;
  const tr = state.tr;
  let changed = false;
  state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
    if (!INDENT_TYPES.includes(node.type.name)) return;
    const next = Math.max(0, Math.min(MAX_INDENT, (node.attrs.indent ?? 0) + dir));
    if (next !== node.attrs.indent) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
      changed = true;
    }
    return false;
  });
  if (changed) view.dispatch(tr);
  return true; // keep focus in the editor on Tab
}
