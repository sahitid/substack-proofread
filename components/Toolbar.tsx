"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";

/**
 * Substack-style formatting toolbar. Only tools whose output survives the
 * lossless Substack round trip are included — Substack-native widgets
 * (audio, video, buttons, templates) are intentionally absent.
 */

const STYLES = [
  { label: "Normal text", value: "p" },
  { label: "Heading 1", value: "h1" },
  { label: "Heading 2", value: "h2" },
  { label: "Heading 3", value: "h3" },
  { label: "Heading 4", value: "h4" },
] as const;

function Divider() {
  return <span className="mx-1 h-5 w-px bg-[#E1D8C5]" />;
}

function ToolButton({
  onClick,
  active = false,
  disabled = false,
  title,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault() /* keep editor selection */}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={
        "flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-[15px] transition-colors " +
        (active ? "bg-[#ffede3] text-[#d4551a]" : "text-[#4A443B] hover:bg-[#F4EEE1]") +
        (disabled ? " cursor-not-allowed opacity-35" : "")
      }
    >
      {children}
    </button>
  );
}

export default function Toolbar({
  editor,
  extra,
  commentSlot,
}: {
  editor: Editor;
  extra?: React.ReactNode;
  /** Comment button, rendered in the media cluster where Substack puts its bubble icon. */
  commentSlot?: React.ReactNode;
}) {
  // Re-render on every selection/content change so active states stay live.
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    editor.on("transaction", tick);
    return () => {
      editor.off("transaction", tick);
    };
  }, [editor]);

  const [styleOpen, setStyleOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const styleRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!styleRef.current?.contains(e.target as Node)) setStyleOpen(false);
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const currentStyle = editor.isActive("heading", { level: 1 })
    ? "Heading 1"
    : editor.isActive("heading", { level: 2 })
      ? "Heading 2"
      : editor.isActive("heading", { level: 3 })
        ? "Heading 3"
        : editor.isActive("heading", { level: 4 })
          ? "Heading 4"
          : "Style";

  const applyStyle = (value: (typeof STYLES)[number]["value"]) => {
    const chain = editor.chain().focus();
    if (value === "p") chain.setParagraph().run();
    else chain.setHeading({ level: Number(value[1]) as 1 | 2 | 3 | 4 }).run();
    setStyleOpen(false);
  };

  const insertImage = () => {
    const url = window.prompt("Image URL (re-hosted on Substack's CDN when the author pushes)");
    if (!url) return;
    const src = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    // Substack's exact two-level structure: captionedImage > image2.
    editor
      .chain()
      .focus()
      .insertContent({
        type: "captionedImage",
        content: [{ type: "image2", attrs: { raw: { src, fullscreen: true, imageSize: "normal" } } }],
      })
      .run();
  };

  const insertFootnote = () => {
    let count = 0;
    editor.state.doc.descendants((node) => {
      if (node.type.name === "footnoteAnchor") count++;
    });
    const number = count + 1;
    editor
      .chain()
      .focus()
      .insertContent({ type: "footnoteAnchor", attrs: { raw: { number } } })
      .run();
    // Append the footnote body at the very end of the doc (fresh position
    // after the anchor insert above).
    editor
      .chain()
      .insertContentAt(editor.state.doc.content.size, {
        type: "footnote",
        attrs: { raw: { number } },
        content: [{ type: "paragraph", content: [{ type: "text", text: "Write the footnote here." }] }],
      })
      .run();
  };

  const setLink = () => {
    if (editor.isActive("link")) {
      editor.chain().focus().extendMarkRange("link").unsetMark("link").run();
      return;
    }
    const href = window.prompt("Link URL");
    if (!href) return;
    const url = /^https?:\/\//i.test(href) ? href : `https://${href}`;
    // Substack's exact link attr shape, so the round trip stays byte-identical.
    editor
      .chain()
      .focus()
      .setMark("link", { href: url, target: "_blank", rel: "nofollow ugc noopener" })
      .run();
  };

  return (
    <div className="flex flex-wrap items-center justify-center gap-0.5 px-4 py-1.5">
      <ToolButton title="Undo" onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
      </ToolButton>
      <ToolButton title="Redo" onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
      </ToolButton>

      <Divider />

      <div className="relative" ref={styleRef}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setStyleOpen((o) => !o)}
          className="flex h-8 items-center gap-1 rounded-md px-2 text-[13px] font-medium text-[#4A443B] hover:bg-[#F4EEE1]"
        >
          {currentStyle}
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        {styleOpen && (
          <div className="absolute left-0 top-9 z-30 w-44 rounded-lg border border-[#E1D8C5] bg-white py-1 shadow-[0_6px_20px_rgba(35,32,25,0.12)]">
            {STYLES.map((s) => (
              <button
                key={s.value}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applyStyle(s.value)}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-[#F8F4EA]"
                style={
                  s.value === "p"
                    ? undefined
                    : { fontFamily: "var(--font-serif), Georgia, serif", fontWeight: 700, fontSize: `${1.25 - 0.08 * Number(s.value[1])}rem` }
                }
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <Divider />

      <ToolButton title="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleMark("bold").run()}>
        <span className="font-bold">B</span>
      </ToolButton>
      <ToolButton title="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleMark("italic").run()}>
        <span className="font-serif-post italic">I</span>
      </ToolButton>
      <ToolButton title="Strikethrough" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleMark("strike").run()}>
        <span className="line-through">S</span>
      </ToolButton>
      <ToolButton title="Inline code" active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleMark("code").run()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m16 18 6-6-6-6" /><path d="m8 6-6 6 6 6" /></svg>
      </ToolButton>

      <Divider />

      <ToolButton title="Link" active={editor.isActive("link")} onClick={setLink}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
      </ToolButton>
      <ToolButton title="Insert image from URL" onClick={insertImage}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" /></svg>
      </ToolButton>
      {commentSlot}
      <ToolButton title="Insert footnote" onClick={insertFootnote}>
        <span className="font-serif-post text-[13px]">
          x<sup className="text-[9px] font-bold text-[#d4551a]">1</sup>
        </span>
      </ToolButton>

      <Divider />

      <ToolButton title="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="9" x2="21" y1="6" y2="6" /><line x1="9" x2="21" y1="12" y2="12" /><line x1="9" x2="21" y1="18" y2="18" /><circle cx="4.5" cy="6" r="1" fill="currentColor" /><circle cx="4.5" cy="12" r="1" fill="currentColor" /><circle cx="4.5" cy="18" r="1" fill="currentColor" /></svg>
      </ToolButton>
      <ToolButton title="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="10" x2="21" y1="6" y2="6" /><line x1="10" x2="21" y1="12" y2="12" /><line x1="10" x2="21" y1="18" y2="18" /><path d="M4 6h1v4" /><path d="M4 10h2" /><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" /></svg>
      </ToolButton>

      <Divider />

      <div className="relative" ref={moreRef}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setMoreOpen((o) => !o)}
          className={
            "flex h-8 items-center gap-1 rounded-md px-2 text-[13px] font-medium hover:bg-[#F4EEE1] " +
            (editor.isActive("blockquote") || editor.isActive("codeBlock") ? "text-[#d4551a]" : "text-[#4A443B]")
          }
        >
          More
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        {moreOpen && (
          <div className="absolute right-0 top-9 z-30 w-44 rounded-lg border border-[#E1D8C5] bg-white py-1 shadow-[0_6px_20px_rgba(35,32,25,0.12)]">
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().toggleBlockquote().run();
                setMoreOpen(false);
              }}
              className={
                "flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-[#F8F4EA] " +
                (editor.isActive("blockquote") ? "text-[#d4551a]" : "")
              }
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M3 21c3.7-1.3 6-4.3 6-8V5H3v8h4c0 2.3-1.5 4.2-4 5.2V21Zm12 0c3.7-1.3 6-4.3 6-8V5h-6v8h4c0 2.3-1.5 4.2-4 5.2V21Z" /></svg>
              Quote
            </button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().toggleCodeBlock().run();
                setMoreOpen(false);
              }}
              className={
                "flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-[#F8F4EA] " +
                (editor.isActive("codeBlock") ? "text-[#d4551a]" : "")
              }
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m9 10-2 2 2 2" /><path d="m15 10 2 2-2 2" /></svg>
              Code block
            </button>
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                editor.chain().focus().setHorizontalRule().run();
                setMoreOpen(false);
              }}
              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm hover:bg-[#F8F4EA]"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></svg>
              Divider
            </button>
          </div>
        )}
      </div>

      {extra && (
        <>
          <Divider />
          {extra}
        </>
      )}
    </div>
  );
}
