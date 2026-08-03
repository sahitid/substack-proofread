"use client";

import { use, useEffect, useState } from "react";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import { getConnection, getOwnerToken } from "@/lib/client/connection";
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
  const [ownerToken, setOwnerToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [comments, setComments] = useState<CommentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pushState, setPushState] = useState<"idle" | "pushing" | "done" | "error">("idle");
  const [pushError, setPushError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Owner token comes from the URL fragment (never sent to the server in the
    // URL) or from this browser's session registry.
    const fromHash = window.location.hash.slice(1) || null;
    const token = fromHash ?? getOwnerToken(id);
    if (!token) {
      setError("This page only works from the browser where you created the review session (or via your owner link).");
      return;
    }
    setOwnerToken(token);
    fetch(`/api/sessions/${id}`, { headers: { "x-owner-token": token } })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
        return r.json();
      })
      .then((d) => {
        setSession(d.session);
        setComments(d.comments);
      })
      .catch((e) => setError(String(e instanceof Error ? e.message : e)));
  }, [id]);

  if (error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <span className="wordmark text-3xl">
          Proofread<span className="dot">.</span>
        </span>
        <p className="mt-6 max-w-md text-[#454545]">{error}</p>
        <a href="/" className="btn-orange mt-6 px-5 py-2 text-sm">Go home</a>
      </main>
    );
  }
  if (!session || !comments || !ownerToken) {
    return <main className="flex min-h-screen items-center justify-center text-[#9b9b9b]">Opening the draft…</main>;
  }

  const saveDoc = async (doc: PMNode) => {
    const r = await fetch(`/api/sessions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-owner-token": ownerToken },
      body: JSON.stringify({ doc }),
    });
    if (!r.ok) throw new Error("save failed");
  };

  const push = async (editor: { getJSON: () => unknown }, force: boolean) => {
    const conn = getConnection();
    if (!conn) {
      setPushState("error");
      setPushError("Connect your Substack on the home page first — pushing needs your session cookie.");
      return;
    }
    setPushState("pushing");
    setPushError(null);
    try {
      // Persist exactly what's on screen before pushing.
      await saveDoc(editor.getJSON() as PMNode);
      const r = await fetch(`/api/sessions/${id}/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-owner-token": ownerToken },
        body: JSON.stringify({ connectSid: conn.connectSid, force }),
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

  const copyShareLink = () => {
    void navigator.clipboard.writeText(`${window.location.origin}/p/${session.shareToken}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div>
      {pushError && (
        <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-center text-sm text-red-700">{pushError}</div>
      )}
      <ReviewEditor
        initialDoc={session.doc}
        title={session.draftTitle}
        comments={comments}
        userName="Author"
        role="owner"
        readOnly={session.status !== "open"}
        backHref="/"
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
        ownerActions={(editor) =>
          session.status === "pushed" || pushState === "done" ? (
            <span className="text-sm font-medium text-green-700">✓ Pushed to Substack</span>
          ) : (
            <>
              <button onClick={copyShareLink} className="btn-ghost px-4 py-2 text-sm">
                {copied ? "Copied!" : "Copy share link"}
              </button>
              {pushState === "error" && pushError?.includes("unresolved") && (
                <button onClick={() => void push(editor, true)} className="btn-ghost px-3 py-2 text-sm !text-[#d4551a]">
                  Accept all &amp; push
                </button>
              )}
              <button
                onClick={() => void push(editor, false)}
                disabled={pushState === "pushing"}
                className="btn-orange px-4 py-2 text-sm"
              >
                {pushState === "pushing" ? "Pushing…" : "Push to Substack"}
              </button>
            </>
          )
        }
      />
    </div>
  );
}
