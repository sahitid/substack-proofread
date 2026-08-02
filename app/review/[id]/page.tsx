"use client";

import { use, useEffect, useState } from "react";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import type { PMNode } from "@/lib/editor/convert";

type SessionRow = {
  id: string;
  draft_title: string | null;
  doc: PMNode;
  status: string;
  share_token: string;
  substack_draft_id: number;
};

export default function OwnerReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [comments, setComments] = useState<CommentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pushState, setPushState] = useState<"idle" | "pushing" | "done" | "error">("idle");
  const [pushError, setPushError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/sessions/${id}`)
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = "/login";
          throw new Error("unauthorized");
        }
        if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
        return r.json();
      })
      .then((d) => {
        setSession(d.session);
        setComments(d.comments);
      })
      .catch((e) => setError(String(e)));
  }, [id]);

  if (error) return <main className="p-12 text-center text-red-600">{error}</main>;
  if (!session || !comments) return <main className="p-12 text-center text-gray-500">Loading…</main>;

  const saveDoc = async (doc: PMNode) => {
    const r = await fetch(`/api/sessions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc }),
    });
    if (!r.ok) throw new Error("save failed");
  };

  const push = async (editor: { getJSON: () => unknown }, force: boolean) => {
    setPushState("pushing");
    setPushError(null);
    try {
      // Persist exactly what's on screen before pushing.
      await saveDoc(editor.getJSON() as PMNode);
      const r = await fetch(`/api/sessions/${id}/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const body = await r.json();
      if (!r.ok) {
        setPushState("error");
        setPushError(body.error ?? r.statusText);
        return;
      }
      setPushState("done");
    } catch (e) {
      setPushState("error");
      setPushError(String(e));
    }
  };

  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 pt-4">
        <a href="/" className="text-sm text-gray-500 hover:underline">← Back to drafts</a>
      </div>
      <ReviewEditor
        initialDoc={session.doc}
        title={session.draft_title}
        comments={comments}
        userName="Author"
        role="owner"
        readOnly={session.status !== "open"}
        onSaveDoc={saveDoc}
        onAddComment={async (markId, body) => {
          const r = await fetch(`/api/p/${session.share_token}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ markId, author: "Author", body }),
          });
          if (!r.ok) return null;
          return (await r.json()).comment as CommentRow;
        }}
        onResolveComment={async (commentId, resolved) => {
          await fetch(`/api/p/${session.share_token}/comments`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ commentId, resolved }),
          });
        }}
        ownerActions={(editor) => (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
            {session.status === "pushed" ? (
              <span className="text-sm font-medium text-green-700 dark:text-green-400">
                ✓ Pushed back to Substack
              </span>
            ) : pushState === "done" ? (
              <span className="text-sm font-medium text-green-700 dark:text-green-400">
                ✓ Pushed! Open the draft on Substack to verify, then publish from there.
              </span>
            ) : (
              <>
                <button
                  onClick={() => void push(editor, false)}
                  disabled={pushState === "pushing"}
                  className="rounded-md bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {pushState === "pushing" ? "Pushing…" : "⬆ Push to Substack draft"}
                </button>
                {pushState === "error" && pushError?.includes("unresolved") && (
                  <button
                    onClick={() => void push(editor, true)}
                    className="rounded-md border border-orange-600 px-3 py-2 text-sm font-medium text-orange-700 hover:bg-orange-50 dark:text-orange-400"
                  >
                    Accept remaining &amp; push anyway
                  </button>
                )}
                {pushError && <span className="text-sm text-red-600">{pushError}</span>}
                <span className="ml-auto text-xs text-gray-500">
                  Share link: <code className="select-all">{`${typeof window !== "undefined" ? window.location.origin : ""}/p/${session.share_token}`}</code>
                </span>
              </>
            )}
          </div>
        )}
      />
    </div>
  );
}
