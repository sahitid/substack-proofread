"use client";

import { use, useEffect, useState } from "react";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import type { PMNode } from "@/lib/editor/convert";

type SessionRow = {
  id: string;
  draftTitle: string | null;
  doc: PMNode;
  status: string;
  shareToken: string;
  substackDraftId: number;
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

  if (error) return <main className="flex min-h-screen items-center justify-center text-red-600">{error}</main>;
  if (!session || !comments) {
    return <main className="flex min-h-screen items-center justify-center text-[#9b9b9b]">Opening the draft…</main>;
  }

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
    <ReviewEditor
      initialDoc={session.doc}
      title={session.draftTitle}
      comments={comments}
      userName="Author"
      role="owner"
      readOnly={session.status !== "open"}
      onSaveDoc={saveDoc}
      onAddComment={async (markId, body) => {
        const r = await fetch(`/api/p/${session.shareToken}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markId, author: "Author", body }),
        });
        if (!r.ok) return null;
        return (await r.json()).comment as CommentRow;
      }}
      onResolveComment={async (commentId, resolved) => {
        await fetch(`/api/p/${session.shareToken}/comments`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ commentId, resolved }),
        });
      }}
      ownerActions={(editor) => (
        <div className="mx-auto flex h-12 max-w-5xl flex-wrap items-center gap-3 px-4 text-sm">
          <a href="/" className="text-[#6b6b6b] hover:text-[#1a1a1a]">
            ← Drafts
          </a>
          {session.status === "pushed" ? (
            <span className="font-medium text-green-700">✓ Pushed back to Substack</span>
          ) : pushState === "done" ? (
            <span className="font-medium text-green-700">
              ✓ Pushed! Open the draft on Substack to verify, then publish from there.
            </span>
          ) : (
            <>
              <button
                onClick={() => void push(editor, false)}
                disabled={pushState === "pushing"}
                className="btn-orange px-4 py-1.5"
              >
                {pushState === "pushing" ? "Pushing…" : "⬆ Push to Substack"}
              </button>
              {pushState === "error" && pushError?.includes("unresolved") && (
                <button onClick={() => void push(editor, true)} className="btn-ghost px-3 py-1.5 !text-[#d4551a]">
                  Accept remaining &amp; push anyway
                </button>
              )}
              {pushError && <span className="text-red-600">{pushError}</span>}
              <span className="ml-auto hidden text-xs text-[#9b9b9b] md:block">
                Share link:{" "}
                <code className="select-all rounded bg-[#f5f5f5] px-1.5 py-0.5">
                  {`${typeof window !== "undefined" ? window.location.origin : ""}/p/${session.shareToken}`}
                </code>
              </span>
            </>
          )}
        </div>
      )}
    />
  );
}
