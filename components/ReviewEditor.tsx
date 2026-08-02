"use client";

import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { editorExtensions } from "@/lib/editor/extensions";
import type { PMNode } from "@/lib/editor/convert";

export type CommentRow = {
  id: string;
  mark_id: string;
  author_name: string;
  body: string;
  resolved: boolean;
  created_at: string;
};

type Props = {
  initialDoc: PMNode;
  title: string | null;
  comments: CommentRow[];
  userName: string;
  /** guest = suggestion mode locked on; owner = direct edits + accept/reject controls */
  role: "guest" | "owner";
  readOnly?: boolean;
  onSaveDoc: (doc: PMNode) => Promise<void>;
  onAddComment: (markId: string, body: string) => Promise<CommentRow | null>;
  onResolveComment: (commentId: string, resolved: boolean) => Promise<void>;
  /** Owner-only footer actions (push button etc.) rendered under the toolbar. */
  ownerActions?: (editor: Editor) => React.ReactNode;
};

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
}: Props) {
  const [comments, setComments] = useState<CommentRow[]>(initialComments);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [activeMarkId, setActiveMarkId] = useState<string | null>(null);
  const [draftComment, setDraftComment] = useState("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useEditor({
    extensions: editorExtensions({
      trackChanges: role === "guest",
      userId: userName,
      userName,
    }),
    content: initialDoc,
    editable: !readOnly,
    immediatelyRender: false,
    onUpdate: ({ editor }) => {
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
        void onSaveDoc(editor.getJSON() as PMNode);
      }
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [editor, onSaveDoc]);

  const startComment = useCallback(() => {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    if (from === to) {
      alert("Select some text to comment on first.");
      return;
    }
    const markId = crypto.randomUUID();
    editor.chain().focus().setMark("comment", { id: markId }).run();
    setActiveMarkId(markId);
    setDraftComment("");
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
    if (editor && activeMarkId) {
      // Remove the orphan mark we just applied.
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

  if (!editor) return <div className="p-8 text-gray-500">Loading editor…</div>;

  const openComments = comments.filter((c) => !c.resolved);
  const resolvedComments = comments.filter((c) => c.resolved);

  return (
    <div className="mx-auto flex max-w-6xl gap-6 px-4 py-6">
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-10 mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white/95 p-2 shadow-sm backdrop-blur dark:border-gray-700 dark:bg-gray-900/95">
          <span className="truncate px-2 font-semibold">{title ?? "Untitled draft"}</span>
          <span
            className={
              "rounded px-2 py-0.5 text-xs " +
              (saveState === "saved"
                ? "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300"
                : saveState === "error"
                  ? "bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300"
                  : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300")
            }
          >
            {saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed — retrying on next edit" : "Unsaved"}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {!readOnly && (
              <button
                onClick={startComment}
                className="rounded-md bg-amber-500 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-600"
              >
                💬 Comment
              </button>
            )}
            {role === "owner" && !readOnly && (
              <>
                <button
                  onClick={() => editor.commands.acceptChange()}
                  className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700"
                  title="Accept the suggestion at the cursor"
                >
                  ✓ Accept
                </button>
                <button
                  onClick={() => editor.commands.rejectChange()}
                  className="rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
                  title="Reject the suggestion at the cursor"
                >
                  ✗ Reject
                </button>
                <button
                  onClick={() => editor.commands.acceptAllChanges()}
                  className="rounded-md border border-green-600 px-3 py-1.5 text-sm font-medium text-green-700 hover:bg-green-50 dark:text-green-400"
                >
                  Accept all
                </button>
                <button
                  onClick={() => editor.commands.rejectAllChanges()}
                  className="rounded-md border border-red-600 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 dark:text-red-400"
                >
                  Reject all
                </button>
              </>
            )}
          </div>
        </div>

        {role === "guest" && !readOnly && (
          <p className="mb-4 rounded-md bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950 dark:text-blue-200">
            You&apos;re in <strong>suggestion mode</strong> — your edits show as tracked changes for{" "}
            the author to accept or reject. Select text and hit 💬 to leave a comment. Everything
            saves automatically.
          </p>
        )}

        {activeMarkId && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950">
            <textarea
              autoFocus
              value={draftComment}
              onChange={(e) => setDraftComment(e.target.value)}
              placeholder="Write your comment…"
              className="w-full rounded-md border border-gray-300 bg-white p-2 text-sm dark:border-gray-600 dark:bg-gray-800"
              rows={2}
            />
            <div className="mt-2 flex gap-2">
              <button onClick={submitComment} className="rounded-md bg-amber-500 px-3 py-1 text-sm font-medium text-white hover:bg-amber-600">
                Add comment
              </button>
              <button onClick={cancelComment} className="rounded-md px-3 py-1 text-sm text-gray-600 hover:bg-gray-100 dark:text-gray-300">
                Cancel
              </button>
            </div>
          </div>
        )}

        {ownerActions?.(editor)}

        <div className="prose-container rounded-lg border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <EditorContent editor={editor} />
        </div>
      </div>

      <aside className="w-72 shrink-0">
        <h3 className="mb-2 text-sm font-semibold text-gray-500 dark:text-gray-400">
          Comments ({openComments.length})
        </h3>
        <div className="space-y-2">
          {openComments.length === 0 && (
            <p className="text-sm text-gray-400">No comments yet.</p>
          )}
          {openComments.map((c) => (
            <div
              key={c.id}
              className="cursor-pointer rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-sm hover:border-amber-400 dark:border-gray-700 dark:bg-gray-900"
              onClick={() => jumpToMark(c.mark_id)}
            >
              <div className="mb-1 flex items-center justify-between">
                <span className="font-semibold">{c.author_name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void resolve(c.id, true);
                  }}
                  className="text-xs text-green-600 hover:underline"
                >
                  Resolve
                </button>
              </div>
              <p className="whitespace-pre-wrap text-gray-700 dark:text-gray-300">{c.body}</p>
            </div>
          ))}
          {resolvedComments.length > 0 && (
            <details className="pt-2">
              <summary className="cursor-pointer text-xs text-gray-400">
                {resolvedComments.length} resolved
              </summary>
              <div className="mt-2 space-y-2 opacity-60">
                {resolvedComments.map((c) => (
                  <div key={c.id} className="rounded-lg border border-gray-200 p-3 text-sm dark:border-gray-700">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{c.author_name}</span>
                      <button onClick={() => void resolve(c.id, false)} className="text-xs text-gray-500 hover:underline">
                        Reopen
                      </button>
                    </div>
                    <p className="line-through">{c.body}</p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </aside>
    </div>
  );
}
