"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EditorContent, Extension, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { BackgroundColor, Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import TextAlign from "@tiptap/extension-text-align";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronDown,
  Code,
  CodeXml,
  Columns2,
  Eraser,
  FileCode,
  Heading2,
  Heading3,
  Heading4,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Info,
  Italic,
  Keyboard,
  Lightbulb,
  Link,
  Link2,
  List,
  ListOrdered,
  Minus,
  MoreHorizontal,
  Palette,
  Pilcrow,
  Plus,
  Quote,
  Smile,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Table as TableIcon,
  TextSearch,
  Trash2,
  TriangleAlert,
  Type,
  Underline as UnderlineIcon,
} from "lucide-react";
import { MediaPicker } from "@/components/admin/media-picker";
import { Callout, Figure, changeIndent, Indent, MediaText } from "./extensions";
import { Dialog, Dropdown, MenuItem, MenuLabel, MenuSep, ToolButton } from "./menu";

const mod = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

const TEXT_COLORS = [
  ["Default", ""],
  ["Gray", "#6b7280"],
  ["Red", "#dc2626"],
  ["Orange", "#ea580c"],
  ["Amber", "#d97706"],
  ["Green", "#16a34a"],
  ["Teal", "#0d9488"],
  ["Blue", "#2563eb"],
  ["Purple", "#7c3aed"],
  ["Pink", "#db2777"],
] as const;
const HIGHLIGHTS = [
  ["None", ""],
  ["Yellow", "#fef08a"],
  ["Green", "#bbf7d0"],
  ["Blue", "#bfdbfe"],
  ["Red", "#fecaca"],
  ["Purple", "#e9d5ff"],
  ["Orange", "#fed7aa"],
] as const;
const FONT_SIZES = [
  ["Small", "14px"],
  ["Normal", ""],
  ["Large", "21px"],
  ["Huge", "26px"],
] as const;
const EMOJIS =
  "😀 😃 😄 😁 😆 😅 😂 🙂 😉 😊 😍 🤩 😎 🤔 🤗 😮 😢 😭 😡 👍 👎 👏 🙌 🙏 💪 👀 🔥 ✨ ⭐ 🌟 💥 🎉 🎊 🎁 🏆 🥇 🎯 🎲 🎰 🃏 ♠️ ♥️ ♦️ ♣️ 💰 💵 💸 💎 🪙 📈 📉 ⚽ 🏏 🏀 🎾 🏈 🏇 ⏰ ✅ ❌ ⚠️ ❓ ❗ 💡 📌 📣 🔒 🔑 🚀 ❤️ 💚 💙 🇮🇳 🇬🇧".split(" ");

type Dlg = null | "link" | "imageUrl" | "table" | "html" | "shortcuts" | "emoji";
type Picker = null | { mode: "image" | "mediaText" };

// ---------- find & replace ----------

type Match = { from: number; to: number };
function findMatches(editor: Editor, query: string, matchCase: boolean): Match[] {
  if (!query) return [];
  const out: Match[] = [];
  const q = matchCase ? query : query.toLowerCase();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    // one char per leaf inline node keeps string offsets aligned with document positions
    let text = node.textBetween(0, node.content.size, undefined, "￼");
    if (!matchCase) text = text.toLowerCase();
    for (let i = text.indexOf(q); i !== -1; i = text.indexOf(q, i + q.length)) out.push({ from: pos + 1 + i, to: pos + 1 + i + q.length });
    return false;
  });
  return out;
}

function FindReplace({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [idx, setIdx] = useState(0);
  const matches = useMemo(() => findMatches(editor, find, matchCase), [editor, find, matchCase, editor.state.doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = matches.length ? Math.min(idx, matches.length - 1) : -1;

  const go = (i: number) => {
    if (!matches.length) return;
    const n = (i + matches.length) % matches.length;
    setIdx(n);
    editor.chain().setTextSelection(matches[n]).scrollIntoView().run();
  };
  const replaceOne = () => {
    if (cur < 0) return;
    const m = matches[cur];
    editor.chain().insertContentAt(m, replace).run();
    setIdx(cur);
  };
  const replaceAll = () => {
    if (!matches.length) return;
    const tr = editor.state.tr;
    for (const m of [...matches].reverse()) tr.insertText(replace, m.from, m.to);
    editor.view.dispatch(tr);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-[#eceef1] px-2 pt-2 text-sm">
      <input
        autoFocus
        value={find}
        onChange={(e) => {
          setFind(e.target.value);
          setIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            go(cur + (e.shiftKey ? -1 : 1));
          }
          if (e.key === "Escape") onClose();
        }}
        placeholder="Find"
        className="admin-input h-8 w-44 py-1"
      />
      <input value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" className="admin-input h-8 w-44 py-1" />
      <span className="min-w-16 text-xs text-[#8a9099]">{find ? (matches.length ? `${cur + 1} of ${matches.length}` : "No results") : ""}</span>
      <button type="button" className="admin-btn-ghost h-8 px-3 py-0 text-xs" disabled={!matches.length} onClick={() => go(cur - 1)}>
        Prev
      </button>
      <button type="button" className="admin-btn-ghost h-8 px-3 py-0 text-xs" disabled={!matches.length} onClick={() => go(cur + 1)}>
        Next
      </button>
      <button type="button" className="admin-btn-ghost h-8 px-3 py-0 text-xs" disabled={cur < 0} onClick={replaceOne}>
        Replace
      </button>
      <button type="button" className="admin-btn-ghost h-8 px-3 py-0 text-xs" disabled={!matches.length} onClick={replaceAll}>
        Replace all
      </button>
      <label className="flex items-center gap-1.5 text-xs text-[#50565f]">
        <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Match case
      </label>
      <button type="button" onClick={onClose} className="ml-auto text-xs text-[#8a9099] hover:text-[#15181d]">
        Close
      </button>
    </div>
  );
}

// ---------- slash menu ----------

type SlashItem = { label: string; keywords: string; icon: React.ReactNode; run: (e: Editor) => void };

export function RichEditor({
  initialHtml,
  onChange,
  onReady,
  editable = true,
}: {
  initialHtml: string;
  onChange: (html: string) => void;
  onReady?: (e: Editor) => void;
  editable?: boolean;
}) {
  const [dlg, setDlg] = useState<Dlg>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [finding, setFinding] = useState(false);
  const [slash, setSlash] = useState<{ query: string; from: number; left: number; top: number; index: number } | null>(null);
  const slashRef = useRef(slash);
  useLayoutEffect(() => {
    slashRef.current = slash;
  });
  const handlersRef = useRef<{ openFind: () => void; openShortcuts: () => void; openLink: () => void; slashKey: (e: KeyboardEvent) => boolean }>({
    openFind: () => {},
    openShortcuts: () => {},
    openLink: () => {},
    slashKey: () => false,
  });

  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editable,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { target: null, rel: null } },
      }),
      Image.configure({ allowBase64: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TextStyle,
      Color,
      BackgroundColor,
      FontSize,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Subscript,
      Superscript,
      Callout,
      Figure,
      MediaText,
      Indent,
      CharacterCount,
      Placeholder.configure({ placeholder: "Start writing… type / for blocks" }),
      Extension.create({
        name: "adminShortcuts",
        addKeyboardShortcuts() {
          return {
            "Mod-f": () => (handlersRef.current.openFind(), true),
            "Mod-/": () => (handlersRef.current.openShortcuts(), true),
            "Mod-k": () => (handlersRef.current.openLink(), true),
          };
        },
      }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: { class: "rt rt-editor", "aria-label": "Article content" },
      handleKeyDown: (_view, event) => handlersRef.current.slashKey(event),
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  useEffect(() => {
    if (editor) onReady?.(editor);
  }, [editor, onReady]);

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  // ---- slash menu tracking ----
  const items: SlashItem[] = useMemo(
    () => [
      { label: "Text", keywords: "paragraph text", icon: <Pilcrow className="h-4 w-4" />, run: (e) => e.chain().focus().setParagraph().run() },
      { label: "Heading 2", keywords: "h2 heading title", icon: <Heading2 className="h-4 w-4" />, run: (e) => e.chain().focus().setHeading({ level: 2 }).run() },
      { label: "Heading 3", keywords: "h3 heading subtitle", icon: <Heading3 className="h-4 w-4" />, run: (e) => e.chain().focus().setHeading({ level: 3 }).run() },
      { label: "Heading 4", keywords: "h4 heading", icon: <Heading4 className="h-4 w-4" />, run: (e) => e.chain().focus().setHeading({ level: 4 }).run() },
      { label: "Bulleted list", keywords: "ul bullet list", icon: <List className="h-4 w-4" />, run: (e) => e.chain().focus().toggleBulletList().run() },
      { label: "Numbered list", keywords: "ol numbered ordered list", icon: <ListOrdered className="h-4 w-4" />, run: (e) => e.chain().focus().toggleOrderedList().run() },
      { label: "Quote", keywords: "quote blockquote", icon: <Quote className="h-4 w-4" />, run: (e) => e.chain().focus().toggleBlockquote().run() },
      { label: "Image from library", keywords: "image picture photo media", icon: <ImagePlus className="h-4 w-4" />, run: () => setPicker({ mode: "image" }) },
      { label: "Image and text", keywords: "image text columns side", icon: <Columns2 className="h-4 w-4" />, run: () => setPicker({ mode: "mediaText" }) },
      { label: "Image from a web address", keywords: "image url link", icon: <Link className="h-4 w-4" />, run: () => setDlg("imageUrl") },
      { label: "Table", keywords: "table grid", icon: <TableIcon className="h-4 w-4" />, run: () => setDlg("table") },
      { label: "Divider", keywords: "divider hr line rule", icon: <Minus className="h-4 w-4" />, run: (e) => e.chain().focus().setHorizontalRule().run() },
      { label: "Tip", keywords: "tip callout", icon: <Lightbulb className="h-4 w-4" />, run: (e) => insertCallout(e, "tip") },
      { label: "Note", keywords: "note info callout", icon: <Info className="h-4 w-4" />, run: (e) => insertCallout(e, "note") },
      { label: "Warning", keywords: "warning alert callout", icon: <TriangleAlert className="h-4 w-4" />, run: (e) => insertCallout(e, "warning") },
      { label: "Code block", keywords: "code pre", icon: <CodeXml className="h-4 w-4" />, run: (e) => e.chain().focus().toggleCodeBlock().run() },
      { label: "Emoji", keywords: "emoji smiley", icon: <Smile className="h-4 w-4" />, run: () => setDlg("emoji") },
    ],
    [],
  );
  const filtered = useMemo(() => {
    const q = slash?.query.toLowerCase().trim() ?? "";
    return q ? items.filter((i) => `${i.label} ${i.keywords}`.toLowerCase().includes(q)) : items;
  }, [items, slash?.query]);
  const filteredRef = useRef(filtered);
  useLayoutEffect(() => {
    filteredRef.current = filtered;
  });

  const runSlash = useCallback(
    (item: SlashItem) => {
      const s = slashRef.current;
      if (!editor || !s) return;
      editor.chain().focus().deleteRange({ from: s.from, to: editor.state.selection.from }).run();
      setSlash(null);
      item.run(editor);
    },
    [editor],
  );

  useEffect(() => {
    if (!editor) return;
    const check = () => {
      const { $from, empty } = editor.state.selection;
      if (!empty || $from.parent.type.name !== "paragraph") return setSlash(null);
      const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
      const m = /^\/([\w ]{0,24})$/.exec(before);
      if (!m) return setSlash(null);
      const from = $from.pos - before.length;
      const c = editor.view.coordsAtPos(from);
      setSlash((prev) => ({ query: m[1], from, left: c.left, top: c.bottom + 6, index: prev && prev.query === m[1] ? prev.index : 0 }));
    };
    editor.on("transaction", check);
    return () => {
      editor.off("transaction", check);
    };
  }, [editor]);

  // the editor was created once; route its key handlers to the latest state
  useLayoutEffect(() => {
    handlersRef.current = {
    openFind: () => setFinding(true),
    openShortcuts: () => setDlg("shortcuts"),
    openLink: () => setDlg("link"),
    slashKey: (e: KeyboardEvent) => {
      const s = slashRef.current;
      const list = filteredRef.current;
      if (!s || !list.length) return false;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const d = e.key === "ArrowDown" ? 1 : -1;
        setSlash({ ...s, index: (s.index + d + list.length) % list.length });
        return true;
      }
      if (e.key === "Enter") {
        runSlash(list[Math.min(s.index, list.length - 1)]);
        return true;
      }
      if (e.key === "Escape") {
        setSlash(null);
        return true;
      }
      return false;
    },
    };
  });

  if (!editor) return <div className="rt-editor min-h-[50vh] text-[#a0a5ad]">Loading editor…</div>;

  const blockLabel = editor.isActive("heading", { level: 2 })
    ? "Heading 2"
    : editor.isActive("heading", { level: 3 })
      ? "Heading 3"
      : editor.isActive("heading", { level: 4 })
        ? "Heading 4"
        : editor.isActive("codeBlock")
          ? "Code"
          : "Paragraph";
  const align = (["center", "right", "justify"] as const).find((a) => editor.isActive({ textAlign: a })) ?? "left";
  const AlignIcon = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }[align];
  const fontSize = (editor.getAttributes("textStyle").fontSize as string | undefined) ?? "";
  const c = () => editor.chain().focus();
  const i4 = "h-4 w-4";

  return (
    <div>
      {/* ---------- toolbar ---------- */}
      {editable && (
        <div className="sticky top-3 z-30 mb-6 rounded-2xl border border-[#eceef1] bg-white/95 p-1.5 shadow-[0_6px_24px_-10px_rgba(16,24,40,0.16)] backdrop-blur">
          <div className="flex flex-wrap items-center gap-0.5">
            <Dropdown
              title="Text style"
              width="w-52"
              trigger={
                <span className="flex items-center gap-1 px-1 text-[15px]">
                  {blockLabel} <ChevronDown className="h-3.5 w-3.5" />
                </span>
              }
            >
              {(close) => (
                <>
                  <MenuItem icon={<Pilcrow className={i4} />} label="Paragraph" active={blockLabel === "Paragraph"} onClick={() => (c().setParagraph().run(), close())} />
                  <MenuItem icon={<Heading2 className={i4} />} label={<span className="text-lg font-semibold">Heading 2</span>} active={blockLabel === "Heading 2"} onClick={() => (c().setHeading({ level: 2 }).run(), close())} />
                  <MenuItem icon={<Heading3 className={i4} />} label={<span className="font-semibold">Heading 3</span>} active={blockLabel === "Heading 3"} onClick={() => (c().setHeading({ level: 3 }).run(), close())} />
                  <MenuItem icon={<Heading4 className={i4} />} label={<span className="text-sm font-semibold">Heading 4</span>} active={blockLabel === "Heading 4"} onClick={() => (c().setHeading({ level: 4 }).run(), close())} />
                  <MenuSep />
                  <MenuItem icon={<Quote className={i4} />} label="Quote" active={editor.isActive("blockquote")} onClick={() => (c().toggleBlockquote().run(), close())} />
                  <MenuItem icon={<CodeXml className={i4} />} label="Code block" active={editor.isActive("codeBlock")} onClick={() => (c().toggleCodeBlock().run(), close())} />
                </>
              )}
            </Dropdown>

            <Dropdown title="Font size" width="w-40" active={!!fontSize} trigger={<span className="flex items-center gap-0.5"><Type className={i4} /><ChevronDown className="h-3 w-3" /></span>}>
              {(close) =>
                FONT_SIZES.map(([label, size]) => (
                  <MenuItem
                    key={label}
                    label={<span style={{ fontSize: size || "16px" }}>{label}</span>}
                    active={fontSize === size}
                    onClick={() => (size ? c().setFontSize(size).run() : c().unsetFontSize().run(), close())}
                  />
                ))
              }
            </Dropdown>

            <Sep />
            <ToolButton title={`Bold (${mod}+B)`} active={editor.isActive("bold")} onClick={() => c().toggleBold().run()}>
              <Bold className={i4} />
            </ToolButton>
            <ToolButton title={`Italic (${mod}+I)`} active={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}>
              <Italic className={i4} />
            </ToolButton>
            <ToolButton title={`Underline (${mod}+U)`} active={editor.isActive("underline")} onClick={() => c().toggleUnderline().run()}>
              <UnderlineIcon className={i4} />
            </ToolButton>
            <ToolButton title="Strikethrough" active={editor.isActive("strike")} onClick={() => c().toggleStrike().run()}>
              <Strikethrough className={i4} />
            </ToolButton>
            <Sep />
            <ToolButton title={`Link (${mod}+K)`} active={editor.isActive("link")} onClick={() => setDlg("link")}>
              <Link2 className={i4} />
            </ToolButton>
            <Dropdown title="Text color" width="w-60" trigger={<span className="flex items-center gap-0.5"><Palette className={i4} /><ChevronDown className="h-3 w-3" /></span>}>
              {(close) => (
                <div className="p-1">
                  <MenuLabel>Text color</MenuLabel>
                  <div className="grid grid-cols-5 gap-1.5 px-2 pb-2">
                    {TEXT_COLORS.map(([name, col]) => (
                      <button
                        key={name}
                        type="button"
                        title={name}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => (col ? c().setColor(col).run() : c().unsetColor().run(), close())}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-[#e4e6ea] text-sm font-semibold hover:scale-110"
                        style={{ color: col || "#15181d" }}
                      >
                        A
                      </button>
                    ))}
                  </div>
                  <MenuLabel>Highlight</MenuLabel>
                  <div className="grid grid-cols-5 gap-1.5 px-2 pb-1">
                    {HIGHLIGHTS.map(([name, col]) => (
                      <button
                        key={name}
                        type="button"
                        title={name}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => (col ? c().setBackgroundColor(col).run() : c().unsetBackgroundColor().run(), close())}
                        className="h-8 w-8 rounded-lg border border-[#e4e6ea] hover:scale-110"
                        style={{ background: col || "repeating-linear-gradient(45deg,#fff 0 4px,#eceef1 4px 8px)" }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </Dropdown>
            <Sep />
            <Dropdown title="Alignment" width="w-44" trigger={<span className="flex items-center gap-0.5"><AlignIcon className={i4} /><ChevronDown className="h-3 w-3" /></span>}>
              {(close) =>
                (
                  [
                    ["left", "Align left", AlignLeft],
                    ["center", "Center", AlignCenter],
                    ["right", "Align right", AlignRight],
                    ["justify", "Justify", AlignJustify],
                  ] as const
                ).map(([a, label, Icon]) => <MenuItem key={a} icon={<Icon className={i4} />} label={label} active={align === a} onClick={() => (c().setTextAlign(a).run(), close())} />)
              }
            </Dropdown>
            <ToolButton title="Bulleted list" active={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}>
              <List className={i4} />
            </ToolButton>
            <ToolButton title="Numbered list" active={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}>
              <ListOrdered className={i4} />
            </ToolButton>
            <ToolButton title="Quote" active={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}>
              <Quote className={i4} />
            </ToolButton>
            <Sep />

            <Dropdown
              title="Insert"
              width="w-80"
              trigger={
                <span className="flex items-center gap-1 px-1 text-[15px]">
                  <Plus className={i4} /> Insert <ChevronDown className="h-3.5 w-3.5" />
                </span>
              }
            >
              {(close) => (
                <>
                  <MenuLabel>Media</MenuLabel>
                  <MenuItem icon={<ImagePlus className={i4} />} label="Image from library" onClick={() => (setPicker({ mode: "image" }), close())} />
                  <MenuItem icon={<Columns2 className={i4} />} label="Image and text" onClick={() => (setPicker({ mode: "mediaText" }), close())} />
                  <MenuItem icon={<Link className={i4} />} label="Image from a web address…" onClick={() => (setDlg("imageUrl"), close())} />
                  <MenuSep />
                  <MenuLabel>Blocks</MenuLabel>
                  <MenuItem icon={<TableIcon className={i4} />} label="Table…" onClick={() => (setDlg("table"), close())} />
                  <MenuItem icon={<Minus className={i4} />} label="Divider" hint="---" onClick={() => (c().setHorizontalRule().run(), close())} />
                  <MenuSep />
                  <MenuLabel>Callout boxes</MenuLabel>
                  <MenuItem icon={<Lightbulb className={i4} />} label="Tip" onClick={() => (insertCallout(editor, "tip"), close())} />
                  <MenuItem icon={<Info className={i4} />} label="Note" onClick={() => (insertCallout(editor, "note"), close())} />
                  <MenuItem icon={<TriangleAlert className={i4} />} label="Warning" onClick={() => (insertCallout(editor, "warning"), close())} />
                  <MenuSep />
                  <MenuItem icon={<CodeXml className={i4} />} label="Code block" onClick={() => (c().toggleCodeBlock().run(), close())} />
                  <MenuItem icon={<Smile className={i4} />} label="Emoji" onClick={() => (setDlg("emoji"), close())} />
                </>
              )}
            </Dropdown>

            <Dropdown title="More formatting" align="right" width="w-72" trigger={<MoreHorizontal className={i4} />}>
              {(close) => (
                <>
                  <MenuItem icon={<Code className={i4} />} label="Inline code" active={editor.isActive("code")} onClick={() => (c().toggleCode().run(), close())} />
                  <MenuItem icon={<SubIcon className={i4} />} label="Subscript" active={editor.isActive("subscript")} onClick={() => (c().toggleSubscript().run(), close())} />
                  <MenuItem icon={<SupIcon className={i4} />} label="Superscript" active={editor.isActive("superscript")} onClick={() => (c().toggleSuperscript().run(), close())} />
                  <MenuSep />
                  <MenuItem icon={<IndentIncrease className={i4} />} label="Increase indent" hint="Tab" onClick={() => (changeIndent(editor, 1), close())} />
                  <MenuItem icon={<IndentDecrease className={i4} />} label="Decrease indent" hint="⇧Tab" onClick={() => (changeIndent(editor, -1), close())} />
                  <MenuSep />
                  <MenuItem icon={<Eraser className={i4} />} label="Clear formatting" onClick={() => (c().unsetAllMarks().clearNodes().run(), close())} />
                  <MenuItem icon={<TextSearch className={i4} />} label="Find and replace" hint={`${mod}F`} onClick={() => (setFinding(true), close())} />
                  <MenuItem icon={<Keyboard className={i4} />} label="Keyboard shortcuts" hint={`${mod}/`} onClick={() => (setDlg("shortcuts"), close())} />
                  <MenuItem icon={<FileCode className={i4} />} label="Edit HTML code" onClick={() => (setDlg("html"), close())} />
                </>
              )}
            </Dropdown>
          </div>

          {editor.isActive("table") && <TableTools editor={editor} />}
          {finding && <FindReplace editor={editor} onClose={() => setFinding(false)} />}
        </div>
      )}

      <EditorContent editor={editor} />

      {/* ---------- slash menu ---------- */}
      {slash && filtered.length > 0 && (
        <div
          role="listbox"
          className="fixed z-50 max-h-80 w-64 overflow-y-auto rounded-2xl border border-[#e4e6ea] bg-white p-1.5 shadow-[0_12px_40px_-8px_rgba(16,24,40,0.2)]"
          style={{ left: slash.left, top: Math.min(slash.top, typeof window !== "undefined" ? window.innerHeight - 330 : slash.top) }}
        >
          <MenuLabel>Blocks</MenuLabel>
          {filtered.map((it, i) => (
            <button
              key={it.label}
              type="button"
              role="option"
              aria-selected={i === slash.index}
              onMouseDown={(e) => {
                e.preventDefault();
                runSlash(it);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm ${i === slash.index ? "bg-[#e8f0fd] text-[#0b6bde]" : "text-[#15181d] hover:bg-[#f1f2f4]"}`}
            >
              <span className="text-[#50565f]">{it.icon}</span>
              {it.label}
            </button>
          ))}
        </div>
      )}

      {/* ---------- dialogs ---------- */}
      {dlg === "link" && <LinkDialog editor={editor} onClose={() => setDlg(null)} />}
      {dlg === "imageUrl" && <ImageUrlDialog editor={editor} onClose={() => setDlg(null)} />}
      {dlg === "table" && <TableDialog editor={editor} onClose={() => setDlg(null)} />}
      {dlg === "html" && <HtmlDialog editor={editor} onClose={() => setDlg(null)} />}
      {dlg === "shortcuts" && <ShortcutsDialog onClose={() => setDlg(null)} />}
      {dlg === "emoji" && (
        <Dialog title="Emoji" onClose={() => setDlg(null)}>
          <div className="grid grid-cols-10 gap-1">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  editor.chain().focus().insertContent(e).run();
                  setDlg(null);
                }}
                className="grid h-9 w-9 place-items-center rounded-lg text-xl hover:bg-[#f1f2f4]"
              >
                {e}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {picker && (
        <MediaPicker
          onClose={() => setPicker(null)}
          onSelect={(a) => {
            if (picker.mode === "image") editor.chain().focus().insertContent(figureContent(a)).run();
            else
              editor
                .chain()
                .focus()
                .insertContent({ type: "mediaText", attrs: { src: a.url, alt: a.alt ?? "", side: "left" }, content: [{ type: "paragraph", content: [{ type: "text", text: "Write something to go beside the image…" }] }] })
                .run();
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}

/** A library image as a captioned figure (caption and photo credit come from the media library). */
export function figureContent(a: { url: string; alt?: string; title?: string; caption?: string; photographer?: string; photographerUrl?: string; provider?: string; sourceUrl?: string }) {
  const content: Record<string, unknown>[] = [];
  if (a.caption) content.push({ type: "text", text: a.caption });
  if (a.photographer && a.provider && a.provider !== "upload") {
    const providerName = a.provider === "pexels" ? "Pexels" : a.provider === "unsplash" ? "Unsplash" : a.provider;
    if (content.length) content.push({ type: "text", text: " · " });
    content.push({ type: "text", text: "Photo by " });
    content.push(a.photographerUrl ? { type: "text", text: a.photographer, marks: [{ type: "link", attrs: { href: a.photographerUrl } }] } : { type: "text", text: a.photographer });
    content.push({ type: "text", text: " on " });
    content.push(a.sourceUrl ? { type: "text", text: providerName, marks: [{ type: "link", attrs: { href: a.sourceUrl } }] } : { type: "text", text: providerName });
  }
  return { type: "figure", attrs: { src: a.url, alt: a.alt ?? "", title: a.title || null }, content };
}

const Sep = () => <span className="mx-1 h-5 w-px bg-[#e4e6ea]" />;

function insertCallout(editor: Editor, type: "tip" | "note" | "warning") {
  if (editor.isActive("callout")) {
    editor.chain().focus().updateAttributes("callout", { type }).run();
    return;
  }
  const ok = editor.chain().focus().wrapIn("callout", { type }).run();
  if (!ok) editor.chain().focus().insertContent({ type: "callout", attrs: { type }, content: [{ type: "paragraph" }] }).run();
}

function TableTools({ editor }: { editor: Editor }) {
  const c = () => editor.chain().focus();
  const b = "h-7 rounded-md px-2 text-xs text-[#3c4149] hover:bg-[#f1f2f4] disabled:opacity-35";
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-t border-[#eceef1] px-1 pt-1.5 text-xs">
      <span className="mr-1 text-[#8a9099]">Table:</span>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().addRowBefore().run()}>+ Row above</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().addRowAfter().run()}>+ Row below</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().deleteRow().run()}>− Row</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().addColumnBefore().run()}>+ Col left</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().addColumnAfter().run()}>+ Col right</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().deleteColumn().run()}>− Col</button>
      <button type="button" className={b} onMouseDown={(e) => e.preventDefault()} onClick={() => c().toggleHeaderRow().run()}>Header row</button>
      <button type="button" className={b} disabled={!editor.can().mergeOrSplit()} onMouseDown={(e) => e.preventDefault()} onClick={() => c().mergeOrSplit().run()}>Merge / split</button>
      <button type="button" className={`${b} ml-auto text-[#d92d20]`} onMouseDown={(e) => e.preventDefault()} onClick={() => c().deleteTable().run()}>
        <span className="flex items-center gap-1"><Trash2 className="h-3.5 w-3.5" /> Delete table</span>
      </button>
    </div>
  );
}

function LinkDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const attrs = editor.getAttributes("link") as { href?: string; target?: string };
  const { from, to, empty } = editor.state.selection;
  const [href, setHref] = useState(attrs.href ?? "");
  const [text, setText] = useState(empty ? "" : editor.state.doc.textBetween(from, to, " "));
  const [blank, setBlank] = useState(attrs.target === "_blank");
  const valid = /^(https?:\/\/|\/|mailto:)/.test(href.trim());
  const apply = () => {
    const url = href.trim();
    if (!valid) return;
    const target = blank ? "_blank" : null;
    if (empty && !editor.isActive("link"))
      editor.chain().focus().insertContent({ type: "text", text: text || url, marks: [{ type: "link", attrs: { href: url, target } }] }).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href: url, target }).run();
    onClose();
  };
  return (
    <Dialog title={attrs.href ? "Edit link" : "Add link"} onClose={onClose}>
      <form
        className="space-y-3 text-sm text-[#50565f]"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        {empty && !attrs.href && (
          <label className="block">
            Text to show
            <input value={text} onChange={(e) => setText(e.target.value)} className="admin-input mt-1.5" />
          </label>
        )}
        <label className="block">
          Link
          <input autoFocus value={href} onChange={(e) => setHref(e.target.value)} placeholder="https://… or /blog/…" className="admin-input mt-1.5" />
        </label>
        {href && !valid && <p className="text-xs text-[#d92d20]">Start with https://, / (a page on this site) or mailto:.</p>}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={blank} onChange={(e) => setBlank(e.target.checked)} /> Open in a new tab
        </label>
        <div className="flex gap-2 pt-1">
          <button className="admin-btn" disabled={!valid}>
            Apply
          </button>
          {attrs.href && (
            <button
              type="button"
              className="admin-btn-ghost text-[#d92d20]"
              onClick={() => {
                editor.chain().focus().extendMarkRange("link").unsetLink().run();
                onClose();
              }}
            >
              Remove link
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

function ImageUrlDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [src, setSrc] = useState("");
  const [alt, setAlt] = useState("");
  const valid = /^https:\/\/\S+$/.test(src.trim()) || /^\/[\w\-./]+$/.test(src.trim());
  return (
    <Dialog title="Image from a web address" onClose={onClose}>
      <form
        className="space-y-3 text-sm text-[#50565f]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          editor.chain().focus().setImage({ src: src.trim(), alt }).run();
          onClose();
        }}
      >
        <label className="block">
          Image URL
          <input autoFocus value={src} onChange={(e) => setSrc(e.target.value)} placeholder="https://…" className="admin-input mt-1.5" />
        </label>
        <label className="block">
          Alt text
          <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the image" className="admin-input mt-1.5" />
        </label>
        {src && valid && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="max-h-48 rounded-xl border border-[#e4e6ea]" />
        )}
        <button className="admin-btn" disabled={!valid}>
          Insert image
        </button>
      </form>
    </Dialog>
  );
}

function TableDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [header, setHeader] = useState(true);
  return (
    <Dialog title="Insert table" onClose={onClose} width="max-w-sm">
      <form
        className="space-y-3 text-sm text-[#50565f]"
        onSubmit={(e) => {
          e.preventDefault();
          editor.chain().focus().insertTable({ rows, cols, withHeaderRow: header }).run();
          onClose();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            Rows
            <input type="number" min={1} max={50} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(50, Number(e.target.value))))} className="admin-input mt-1.5" />
          </label>
          <label className="block">
            Columns
            <input type="number" min={1} max={12} value={cols} onChange={(e) => setCols(Math.max(1, Math.min(12, Number(e.target.value))))} className="admin-input mt-1.5" />
          </label>
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> First row is a header
        </label>
        <button className="admin-btn">Insert table</button>
      </form>
    </Dialog>
  );
}

function HtmlDialog({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [html, setHtml] = useState(() => editor.getHTML().replace(/></g, ">\n<"));
  return (
    <Dialog title="Edit HTML code" onClose={onClose} width="max-w-3xl">
      <p className="mb-2 text-xs text-[#8a9099]">Unsupported tags and attributes are removed when you apply, and again when the article is saved.</p>
      <textarea value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} rows={18} className="admin-input font-mono text-xs leading-relaxed" />
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="admin-btn"
          onClick={() => {
            editor.commands.setContent(html.replace(/>\n</g, "><"), { emitUpdate: true });
            onClose();
          }}
        >
          Apply
        </button>
        <button type="button" className="admin-btn-ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}

function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ["Bold", `${mod}+B`],
    ["Italic", `${mod}+I`],
    ["Underline", `${mod}+U`],
    ["Strikethrough", `${mod}+Shift+S`],
    ["Inline code", `${mod}+E`],
    ["Link", `${mod}+K`],
    ["Heading 2 / 3 / 4", `${mod}+Alt+2 / 3 / 4`],
    ["Paragraph", `${mod}+Alt+0`],
    ["Bulleted list", `${mod}+Shift+8`],
    ["Numbered list", `${mod}+Shift+7`],
    ["Quote", `${mod}+Shift+B`],
    ["Code block", `${mod}+Alt+C`],
    ["Indent / outdent", "Tab / Shift+Tab"],
    ["Insert block", "/"],
    ["Divider", "--- then Enter"],
    ["Undo / redo", `${mod}+Z / ${mod}+Shift+Z`],
    ["Find and replace", `${mod}+F`],
    ["Save", `${mod}+S`],
    ["This list", `${mod}+/`],
  ];
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <ul className="divide-y divide-[#eceef1] text-sm">
        {rows.map(([a, k]) => (
          <li key={a} className="flex justify-between py-2">
            <span className="text-[#15181d]">{a}</span>
            <kbd className="rounded-md bg-[#f1f2f4] px-2 py-0.5 font-sans text-xs text-[#50565f]">{k}</kbd>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
