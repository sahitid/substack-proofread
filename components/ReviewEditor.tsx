"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/Toast";
import Toolbar from "@/components/Toolbar";
import { generateHTML } from "@tiptap/core";
import { editorExtensions, schemaExtensions } from "@/lib/editor/extensions";
import { setSyncedContent } from "@/lib/editor/sync";
import { finalizeForPreview, reviewerHue, reviewerNames, reviewerStyles, suggestionRanges } from "@/lib/editor/review-utils";
import type { PMNode } from "@/lib/editor/convert";

export type CommentRow = {
  id: string;
  markId: string;
  authorName: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  parentId?: string | null;
};

type Props = {
  initialDoc: PMNode;
  title: string | null;
  comments: CommentRow[];
  userName: string;
  /** guest = suggestion mode locked on; owner = direct edits + accept/reject controls */
  role: "guest" | "owner";
  readOnly?: boolean;
  onSaveDoc: (doc: PMNode, opts?: { keepalive?: boolean }) => Promise<void>;
  onAddComment: (markId: string, body: string, parentId?: string) => Promise<CommentRow | null>;
  onResolveComment: (commentId: string, resolved: boolean) => Promise<void>;
  /** Primary action (push button etc.) rendered on the top-bar right, Substack "Continue" style. */
  ownerActions?: (editor: Editor) => React.ReactNode;
  /** Where the top-left back chevron points; omitted = wordmark instead (guest view). */
  backHref?: string;
  /** Enables presence heartbeats, live doc sync, and the one-editor-at-a-time lock. */
  shareToken?: string;
};

type PresenceEditor = { name: string; firstSeen: string; lastActive: string };

/** Stroked icons matching the toolbar's icon set (no ✓/✗ text glyphs). */
function CheckIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 12.5 9.5 18 20 6.5" />
    </svg>
  );
}

function CrossIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export default function ReviewEditor({
  initialDoc,
  title,
  comments: initialComments,
  userName,
  role,
  readOnly = false,
  onSaveDoc,
  onAddComment,
  onResolveComment,
  ownerActions,
  backHref,
  shareToken,
}: Props) {
  const [comments, setComments] = useState<CommentRow[]>(initialComments);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [activeMarkId, setActiveMarkId] = useState<string | null>(null);
  const activeMarkIdRef = useRef<string | null>(null);
  activeMarkIdRef.current = activeMarkId;
  const [draftComment, setDraftComment] = useState("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveStateRef = useRef(saveState);
  saveStateRef.current = saveState;
  const [others, setOthers] = useState<PresenceEditor[]>([]);
  const [lockedBy, setLockedBy] = useState<string | null>(null);
  const lastSyncedAt = useRef<string | null>(null);

  const editor = useEditor({
    extensions: editorExtensions({
      trackChanges: role === "guest",
      userId: userName,
      userName,
    }),
    content: initialDoc,
    editable: !readOnly,
    immediatelyRender: false,
    editorProps: {
      // Dragging selected text moves it, which suggestion mode records as
      // "delete everything + re-insert it": one accidental pixel of drag on a
      // highlight crossed out the whole selection. Block the gesture.
      handleDrop: () => true,
      handleDOMEvents: {
        dragstart: (_view, event) => {
          event.preventDefault();
          return true;
        },
      },
    },
    onUpdate: ({ editor }) => {
      saveStateRef.current = "dirty";
      setSaveState("dirty");
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSaveState("saving");
        try {
          await onSaveDoc(editor.getJSON() as PMNode);
          setSaveState("saved");
        } catch {
          setSaveState("error");
        }
      }, 1500);
    },
  });

  // Flush pending save on unload so slow typists don't lose the tail.
  useEffect(() => {
    const flush = () => {
      if (saveTimer.current && editor) {
        clearTimeout(saveTimer.current);
        // keepalive lets the request outlive the closing tab.
        void onSaveDoc(editor.getJSON() as PMNode, { keepalive: true });
      }
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [editor, onSaveDoc]);

  // Presence heartbeat: announce ourselves, learn who else is here, enforce
  // the one-editor-at-a-time mode, and pull fresh content while idle.
  useEffect(() => {
    if (!shareToken || !editor || readOnly) return;
    let stopped = false;

    const beat = async () => {
      try {
        const r = await fetch(`/api/p/${shareToken}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: userName }),
        });
        if (!r.ok || stopped) return;
        const d = (await r.json()) as {
          editors: PresenceEditor[];
          editMode: "open" | "single";
          updatedAt: string;
        };
        const notMe = d.editors.filter((e) => e.name !== userName);
        setOthers(notMe);

        // Single-editor mode: the author always wins; among guests, whoever
        // arrived first keeps the pen. Everyone else watches.
        let locked: string | null = null;
        if (d.editMode === "single" && role !== "owner") {
          const me = d.editors.find((e) => e.name === userName);
          const winner = notMe.find((e) => e.name === "Author" || (me && e.firstSeen < me.firstSeen));
          locked = winner?.name ?? null;
        }
        setLockedBy(locked);
        // Presence changes aren't document edits and must not trigger autosave.
        editor.setEditable(!locked, false);

        // Live sync: adopt others' changes whenever we have nothing unsaved.
        const canSync = () =>
          !stopped &&
          !editor.isDestroyed &&
          saveStateRef.current === "saved" &&
          !editor.isFocused &&
          !editor.view.composing &&
          !activeMarkIdRef.current;
        if (lastSyncedAt.current === null) {
          lastSyncedAt.current = d.updatedAt;
        } else if (
          d.updatedAt > lastSyncedAt.current &&
          // Never swap the document under an active cursor or an open
          // comment composer; we'll catch up on a later beat.
          canSync()
        ) {
          const localDoc = editor.state.doc;
          const dr = await fetch(`/api/p/${shareToken}`);
          if (dr.ok && !stopped) {
            const dd = await dr.json();
            // The user may have resumed editing while the request was in flight.
            if (!canSync() || editor.state.doc !== localDoc) return;
            const { from, to } = editor.state.selection;
            const scrollX = window.scrollX;
            const scrollY = window.scrollY;
            setSyncedContent(editor, dd.doc);
            const max = editor.state.doc.content.size;
            editor.commands.setTextSelection({ from: Math.min(from, max), to: Math.min(to, max) });
            window.scrollTo(scrollX, scrollY);
            if (Array.isArray(dd.comments)) setComments(dd.comments);
            lastSyncedAt.current = dd.updatedAt;
          }
        }
      } catch {
        // presence is best-effort
      }
    };

    void beat();
    const timer = setInterval(() => void beat(), 15_000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [shareToken, editor, readOnly, userName, role]);

  const railRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const [composerOffset, setComposerOffset] = useState(0);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [doneMarked, setDoneMarked] = useState(false);
  const [cardTops, setCardTops] = useState<Record<string, number>>({});
  const [railHeight, setRailHeight] = useState<number | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const topBlockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (shareToken) setDoneMarked(localStorage.getItem(`sp_done_${shareToken}`) === "1");
  }, [shareToken]);

  // Highlighting text surfaces a comment bubble in the margin beside the
  // selection (Google-Docs style), as a visible invitation to comment.
  const [bubbleTop, setBubbleTop] = useState<number | null>(null);
  useEffect(() => {
    if (!editor || readOnly) return;
    const update = () => {
      const { from, to } = editor.state.selection;
      if (to > from && !activeMarkIdRef.current) {
        const selTop = editor.view.coordsAtPos(from).top;
        const railTop = railRef.current?.getBoundingClientRect().top;
        setBubbleTop(railTop === undefined ? null : Math.max(0, Math.round(selTop - railTop)));
      } else {
        setBubbleTop(null);
      }
    };
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("selectionUpdate", update);
    };
  }, [editor, readOnly]);

  const startComment = useCallback(() => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) {
      // Nothing selected: open a general (unanchored) comment instead.
      setComposerOffset(0);
      setActiveMarkId(`general:${crypto.randomUUID()}`);
      setDraftComment("");
      requestAnimationFrame(() => composerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      return;
    }
    // In one-editor-at-a-time mode the doc is read-only for watchers, but
    // commenting must stay open; lift editability just for the mark.
    const wasEditable = editor.isEditable;
    if (!wasEditable) editor.setEditable(true);
    // Anchor the composer card beside the selected line, Google-Docs style.
    const selectionTop = editor.view.coordsAtPos(from).top;
    const railTop = railRef.current?.getBoundingClientRect().top ?? selectionTop;
    setComposerOffset(Math.max(0, Math.round(selectionTop - railTop)));

    const markId = crypto.randomUUID();
    editor.chain().focus().setMark("comment", { id: markId }).run();
    if (!wasEditable) editor.setEditable(false);
    setActiveMarkId(markId);
    setDraftComment("");
    // On stacked layouts the rail lives below the post; bring the composer into view.
    requestAnimationFrame(() => {
      if (window.innerWidth < 1024) composerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }, [editor]);

  const submitComment = useCallback(async () => {
    if (!editor || !activeMarkId || !draftComment.trim()) return;
    const row = await onAddComment(activeMarkId, draftComment.trim());
    if (row) setComments((c) => [...c, row]);
    setActiveMarkId(null);
    setDraftComment("");
    // Persist the doc so the comment mark isn't lost if they leave right away.
    await onSaveDoc(editor.getJSON() as PMNode);
  }, [editor, activeMarkId, draftComment, onAddComment, onSaveDoc]);

  const cancelComment = useCallback(() => {
    if (editor && activeMarkId && !activeMarkId.startsWith("general:")) {
      editor.chain().focus().extendMarkRange("comment").unsetMark("comment").run();
    }
    setActiveMarkId(null);
    setDraftComment("");
  }, [editor, activeMarkId]);

  const jumpToMark = useCallback((markId: string) => {
    const el = document.querySelector(`[data-comment-id="${markId}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.classList.add("comment-flash");
    setTimeout(() => el?.classList.remove("comment-flash"), 1200);
  }, []);

  const resolve = useCallback(
    async (commentId: string, resolved: boolean) => {
      await onResolveComment(commentId, resolved);
      setComments((c) => c.map((x) => (x.id === commentId ? { ...x, resolved } : x)));
    },
    [onResolveComment],
  );

  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const submitReply = useCallback(
    async (parent: CommentRow) => {
      if (!replyText.trim()) return;
      const row = await onAddComment(parent.markId, replyText.trim(), parent.id);
      if (row) setComments((c) => [...c, row]);
      setReplyingTo(null);
      setReplyText("");
    },
    [replyText, onAddComment],
  );

  const gotoSuggestion = useCallback(
    (dir: 1 | -1) => {
      if (!editor) return;
      const ranges = suggestionRanges(editor);
      if (ranges.length === 0) {
        toast("No suggestions in the draft.");
        return;
      }
      const pos = editor.state.selection.from;
      const target =
        dir === 1
          ? (ranges.find((r) => r.from > pos) ?? ranges[0])
          : ([...ranges].reverse().find((r) => r.from < pos - 1) ?? ranges[ranges.length - 1]);
      editor.chain().focus().setTextSelection({ from: target.from, to: target.to }).scrollIntoView().run();
    },
    [editor],
  );

  const markMeDone = useCallback(async () => {
    if (!shareToken) return;
    await fetch(`/api/p/${shareToken}/presence`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: userName, done: true }),
    });
    localStorage.setItem(`sp_done_${shareToken}`, "1");
    setDoneMarked(true);
    toast("Marked as done. The author will see it on their dashboard.");
  }, [shareToken, userName]);

  // Google-Docs-style margin alignment: on wide screens each anchored open
  // comment sits beside its text, nudged down so cards never overlap.
  const layoutCards = useCallback(() => {
    if (!editor || !railRef.current || window.innerWidth < 1024) {
      setCardTops({});
      setRailHeight(null);
      return;
    }
    const railTop = railRef.current.getBoundingClientRect().top;
    let cursor = (topBlockRef.current?.offsetHeight ?? 0) + 8;
    const anchored = comments
      .filter((c) => !c.resolved && !c.parentId && !c.markId.startsWith("general:"))
      .map((c) => {
        const el = document.querySelector(`[data-comment-id="${c.markId}"]`);
        return el ? { id: c.id, y: el.getBoundingClientRect().top - railTop } : null;
      })
      .filter((x): x is { id: string; y: number } => x !== null)
      .sort((a, b) => a.y - b.y);
    const tops: Record<string, number> = {};
    for (const a of anchored) {
      const h = cardRefs.current[a.id]?.offsetHeight ?? 96;
      const top = Math.max(a.y, cursor);
      tops[a.id] = top;
      cursor = top + h + 10;
    }
    setCardTops(tops);
    setRailHeight(cursor);
  }, [editor, comments]);

  useEffect(() => {
    layoutCards();
    const settle = setTimeout(layoutCards, 400); // fonts/images shift anchors
    window.addEventListener("resize", layoutCards);
    return () => {
      clearTimeout(settle);
      window.removeEventListener("resize", layoutCards);
    };
  }, [layoutCards, activeMarkId, saveState, replyingTo]);

  if (!editor) {
    return (
      <div className="flex flex-1 items-center justify-center p-16 text-[15px] text-[#5E574B]">
        Opening the draft…
      </div>
    );
  }

  const topLevel = comments.filter((c) => !c.parentId);
  const repliesFor = (id: string) =>
    comments.filter((c) => c.parentId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const openComments = topLevel.filter((c) => !c.resolved);
  const resolvedComments = topLevel.filter((c) => c.resolved);

  // Comment marks whose text still exists in the document; anything else is
  // an orphan (its anchor was deleted, e.g. by an accepted suggestion).
  const anchoredMarkIds = new Set<string>();
  editor.state.doc.descendants((node) => {
    for (const m of node.marks) {
      if (m.type.name === "comment" && m.attrs.id) anchoredMarkIds.add(m.attrs.id as string);
    }
  });

  const saveLabel =
    saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed" : "Editing…";

  const reviewers = reviewerNames(editor);
  const reviewerCss = reviewerStyles(reviewers);
  const wordCount = editor.state.doc.textContent.trim().split(/\s+/).filter(Boolean).length;
  const pendingSuggestions = suggestionRanges(editor).length;
  const generalComments = openComments.filter((c) => c.markId.startsWith("general:"));
  const anchoredComments = openComments.filter((c) => !c.markId.startsWith("general:"));
  const renderCard = (c: CommentRow, opts: { anchored: boolean; isGeneral: boolean }) => (
    <div
      key={c.id}
      ref={(el) => {
        cardRefs.current[c.id] = el;
      }}
      style={cardTops[c.id] !== undefined ? { position: "absolute", top: cardTops[c.id], left: 0, right: 0 } : undefined}
      className={
        "rounded-lg border border-[#E1D8C5] bg-white p-3.5 text-sm transition-colors " +
        (opts.anchored ? "cursor-pointer hover:border-[#F0A878]" : opts.isGeneral ? "" : "opacity-80")
      }
      onClick={() => opts.anchored && jumpToMark(c.markId)}
    >
      <div className="mb-1 flex items-center justify-between">
        <span className="font-semibold">
          {c.authorName}
          {opts.isGeneral && (
            <span className="ml-1.5 rounded-[3px] bg-[#EFE9DB] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#8a7a63]">
              General
            </span>
          )}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            void resolve(c.id, true);
          }}
          className="text-xs font-medium text-[#ff6719] hover:underline"
        >
          Resolve
        </button>
      </div>
      <p className="whitespace-pre-wrap leading-snug text-[#4A443B]">{c.body}</p>
      {!opts.anchored && !opts.isGeneral && (
        <p className="mt-1 text-xs italic text-[#A89C88]">The text this refers to was removed.</p>
      )}

      {repliesFor(c.id).length > 0 && (
        <div className="mt-2 space-y-2 border-l-2 border-[#EDE6D6] pl-3">
          {repliesFor(c.id).map((r) => (
            <div key={r.id}>
              <span className="text-xs font-semibold">{r.authorName}</span>
              <p className="whitespace-pre-wrap text-[13px] leading-snug text-[#4A443B]">{r.body}</p>
            </div>
          ))}
        </div>
      )}

      {!readOnly &&
        (replyingTo === c.id ? (
          <div className="mt-2" onClick={(e) => e.stopPropagation()}>
            <textarea
              autoFocus
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void submitReply(c);
                }
              }}
              placeholder="Reply…"
              rows={2}
              className="w-full rounded-lg border border-[#E1D8C5] p-2 text-[13px] outline-none focus:border-[#ff6719]"
            />
            <div className="mt-1 flex gap-2">
              <button onClick={() => void submitReply(c)} className="btn-orange px-3 py-1 text-xs">
                Reply
              </button>
              <button
                onClick={() => {
                  setReplyingTo(null);
                  setReplyText("");
                }}
                className="btn-ghost px-3 py-1 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setReplyingTo(c.id);
              setReplyText("");
            }}
            className="mt-1.5 text-xs font-medium text-[#5E574B] hover:text-[#232019] hover:underline"
          >
            Reply
          </button>
        ))}
    </div>
  );

  const previewHtml =
    previewOpen && editor
      ? generateHTML(
          (finalizeForPreview(editor.getJSON() as PMNode) ?? { type: "doc", content: [] }) as never,
          schemaExtensions(),
        )
      : "";

  return (
    <div className="flex min-h-screen flex-col">
      {reviewerCss && <style>{reviewerCss}</style>}
      {/* Top bar — Substack editor layout: back + Saved left, primary action right */}
      <header className="sticky top-0 z-20 border-b border-[#E1D8C5] bg-[#FAF6EB]/95 backdrop-blur">
        <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
          {backHref && (
            <a
              href={backHref}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#4A443B] hover:bg-[#F4EEE1]"
              title="Back to drafts"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
            </a>
          )}
          <span className="min-w-0 max-w-[42vw] truncate text-sm font-medium text-[#4A443B]" title={title ?? "Untitled draft"}>
            {title ?? "Untitled draft"}
          </span>
          <span
            className={
              "flex shrink-0 items-center gap-1.5 rounded-md border border-[#E1D8C5] bg-white px-2.5 py-1 text-xs font-medium " +
              (saveState === "error" ? "text-red-600" : "text-[#5E574B]")
            }
          >
            <span
              className={
                "inline-block h-1.5 w-1.5 rounded-full " +
                (saveState === "saved" ? "bg-green-500" : saveState === "error" ? "bg-red-500" : "bg-amber-400")
              }
            />
            {saveLabel}
          </span>
          {others.length > 0 && (
            <span
              className="flex items-center gap-1.5 rounded-[4px] bg-[#FBEEE1] px-2.5 py-1 text-xs font-medium text-[#d4551a]"
              title={`Also in this draft: ${others.map((o) => o.name).join(", ")}`}
            >
              <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff6719]" />
              {others.length === 1 ? others[0].name : `${others.length} others`} here
            </span>
          )}

          <div className="ml-auto flex items-center gap-2">
            {role === "guest" &&
              !readOnly &&
              shareToken &&
              (doneMarked ? (
                <span className="flex items-center gap-1.5 rounded-[4px] bg-[#E7EFE4] px-3.5 py-2 text-sm font-medium text-[#2E7A44]">
                  <CheckIcon size={14} />
                  Done
                </span>
              ) : (
                <button onClick={() => void markMeDone()} className="btn-orange px-4 py-2 text-sm">
                  Done reviewing
                </button>
              ))}
            {ownerActions?.(editor)}
          </div>
        </div>

        {/* Formatting toolbar */}
        {!readOnly && (
          <div className="border-t border-[#EDE6D6]">
            <Toolbar
              editor={editor}
              commentSlot={
                <button
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={startComment}
                  className="flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-[#4A443B] hover:bg-[#F4EEE1]"
                  title="Comment on the selected text; with nothing selected this leaves general feedback"
                  aria-label="Comment"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2.4-3A8 8 0 1 1 21 12Z" /></svg>
                </button>
              }
              extra={
                role === "owner" ? (
                  <div className="flex items-center gap-0.5">
                    <span className="mr-1 whitespace-nowrap rounded-[4px] bg-[#FBEEE1] px-2.5 py-1 text-[12px] font-semibold text-[#d4551a]">
                      {pendingSuggestions} suggestion{pendingSuggestions === 1 ? "" : "s"}
                    </span>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => gotoSuggestion(-1)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#4A443B] hover:bg-[#F4EEE1]"
                      title="Previous suggestion"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m18 15-6-6-6 6" /></svg>
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => gotoSuggestion(1)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#4A443B] hover:bg-[#F4EEE1]"
                      title="Next suggestion"
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.commands.acceptChange()}
                      className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-green-700 hover:bg-green-50"
                      title="Accept the suggestion at the cursor"
                    >
                      <CheckIcon />
                      Accept
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.commands.rejectChange()}
                      className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-red-700 hover:bg-red-50"
                      title="Reject the suggestion at the cursor"
                    >
                      <CrossIcon />
                      Reject
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.commands.acceptAllChanges()}
                      className="flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-[#4A443B] hover:bg-[#F4EEE1]"
                    >
                      Accept all
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => editor.commands.rejectAllChanges()}
                      className="flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-[#4A443B] hover:bg-[#F4EEE1]"
                    >
                      Reject all
                    </button>
                    <button
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setPreviewOpen(true)}
                      className="flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-[#4A443B] hover:bg-[#F4EEE1]"
                      title="See the draft with every suggestion accepted"
                    >
                      Preview
                    </button>
                  </div>
                ) : undefined
              }
            />
          </div>
        )}
      </header>

      {/* One-editor-at-a-time lock */}
      {lockedBy && (
        <div className="border-b border-[#fde68a] bg-[#fffbeb]">
          <p className="mx-auto max-w-[680px] px-4 py-2.5 text-[13px] leading-snug text-[#92400e]">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: "inline", verticalAlign: "-1px", marginRight: 4 }}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
            <strong>{lockedBy}</strong> is editing right now. This session allows one editor at a
            time, so you can read along and comment until they pause. The page updates automatically.
          </p>
        </div>
      )}

      {/* Guest hint */}
      {role === "guest" && !readOnly && !lockedBy && (
        <div className="border-b border-[#F2DDC8] bg-[#FBF1E6]">
          <p className="mx-auto max-w-[680px] px-4 py-2.5 text-[13px] leading-snug text-[#7C4A22]">
            You&apos;re suggesting as <strong>{userName}</strong>. Your edits appear as tracked changes for the
            author to accept or reject. Select text and hit Comment to discuss it. Everything saves automatically.
          </p>
        </div>
      )}

      {/* Post + comments rail */}
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
        <main className="mx-auto w-full max-w-[720px] py-8">
          <div className="sheet px-6 py-10 sm:px-10">
            <h1
              className="font-serif-post mb-8 text-[36px] font-medium leading-tight tracking-tight"
            >
              {title ?? "Untitled draft"}
            </h1>
            <div className="prose-container pb-6">
              <EditorContent editor={editor} />
            </div>
            <p className="border-t border-[#EDE6D6] pt-3 text-right text-xs text-[#A89C88]">
              {wordCount.toLocaleString()} {wordCount === 1 ? "word" : "words"}
            </p>
          </div>
        </main>

        <aside className="pb-16 lg:pt-10">
          <div ref={railRef} className="lg:relative" style={railHeight ? { minHeight: railHeight } : undefined}>
            {bubbleTop !== null && !activeMarkId && (
              <button
                onMouseDown={(e) => e.preventDefault() /* keep the selection */}
                onClick={() => {
                  setBubbleTop(null);
                  startComment();
                }}
                style={{ top: bubbleTop }}
                className="absolute -left-1 z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-[#E1D8C5] bg-white text-[#5E574B] transition-colors hover:border-[#F0A878] hover:text-[#d4551a] lg:flex"
                title="Comment on this selection"
                aria-label="Comment on this selection"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2.4-3A8 8 0 1 1 21 12Z" /></svg>
              </button>
            )}
            <div ref={topBlockRef}>
              {/* New-comment composer, anchored beside the selected line (Google-Docs style) */}
              {activeMarkId && (
                <div
                  ref={composerRef}
                  className="mb-3 rounded-lg border border-[#F0A878] bg-white p-3"
                  style={
                    typeof window !== "undefined" && window.innerWidth >= 1024
                      ? { marginTop: composerOffset }
                      : undefined
                  }
                >
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#d4551a]">
                    {activeMarkId.startsWith("general:") ? "General feedback" : "New comment"}
                  </p>
                  <textarea
                    autoFocus
                    value={draftComment}
                    onChange={(e) => setDraftComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        void submitComment();
                      }
                      if (e.key === "Escape") cancelComment();
                    }}
                    placeholder={
                      activeMarkId.startsWith("general:")
                        ? "Overall thoughts on the draft…"
                        : "Write your comment…"
                    }
                    className="w-full rounded-lg border border-[#E1D8C5] bg-white p-2.5 text-sm outline-none focus:border-[#ff6719]"
                    rows={3}
                  />
                  <div className="mt-2 flex gap-2">
                    <button onClick={submitComment} className="btn-orange px-3.5 py-1.5 text-sm">
                      Comment
                    </button>
                    <button onClick={cancelComment} className="btn-ghost px-3.5 py-1.5 text-sm">
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <h3 className="mb-3 text-[13px] font-semibold uppercase tracking-wide text-[#94897A]">
                Comments{openComments.length > 0 ? ` (${openComments.length})` : ""}
              </h3>
              {openComments.length === 0 && <p className="text-sm text-[#ABA091]">No comments yet.</p>}

              {generalComments.length > 0 && (
                <div className="mb-2.5 space-y-2.5">
                  {generalComments.map((c) => renderCard(c, { anchored: false, isGeneral: true }))}
                </div>
              )}

              {resolvedComments.length > 0 && (
                <details className="pb-2">
                  <summary className="cursor-pointer text-xs text-[#94897A]">
                    {resolvedComments.length} resolved
                  </summary>
                  <div className="mt-2 space-y-2 opacity-60">
                    {resolvedComments.map((c) => (
                      <div key={c.id} className="rounded-lg border border-[#EDE6D6] bg-white p-3.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{c.authorName}</span>
                          <button onClick={() => void resolve(c.id, false)} className="text-xs text-[#94897A] hover:underline">
                            Reopen
                          </button>
                        </div>
                        <p className="text-[#94897A] line-through">{c.body}</p>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>

            {/* Anchored comments: in flow on small screens, beside their text on large */}
            <div className="mt-2.5 space-y-2.5 lg:mt-0 lg:space-y-0">
              {anchoredComments.map((c) =>
                renderCard(c, { anchored: anchoredMarkIds.has(c.markId), isGeneral: false }),
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Preview: the draft as it will read with every suggestion accepted */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-40 overflow-y-auto bg-black/30 p-4 pb-16 pt-14"
          onClick={() => setPreviewOpen(false)}
        >
          <div className="mx-auto w-full max-w-[720px]" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-[#232019] px-5 py-2.5 text-sm text-[#f7f1e8]">
              <span className="min-w-0 truncate">Preview with every suggestion accepted</span>
              <button
                onClick={() => setPreviewOpen(false)}
                className="shrink-0 font-semibold text-[#f0d9c8] hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="sheet px-6 py-10 sm:px-10">
              <h1 className="font-serif-post mb-8 text-[36px] font-medium leading-tight tracking-tight">
                {title ?? "Untitled draft"}
              </h1>
              <div className="prose-container">
                <div className="tiptap" dangerouslySetInnerHTML={{ __html: previewHtml }} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
