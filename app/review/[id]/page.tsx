"use client";

import { use, useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { toast } from "@/components/Toast";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import { getConnection, getOwnerToken } from "@/lib/client/connection";
import type { PMNode } from "@/lib/editor/convert";

type SessionRow = {
  id: string;
  draftTitle: string | null;
  doc: PMNode;
  status: string;
  shareToken: string;
  subdomain: string;
  substackDraftId: number;
  editMode?: "open" | "single";
};

type VersionRow = { id: string; label: string; createdAt: string };

const relTime = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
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
  const [showHistory, setShowHistory] = useState(false);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [editMode, setEditMode] = useState<"open" | "single">("open");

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
        setEditMode(d.session.editMode ?? "open");
      })
      .catch((e) => setError(String(e instanceof Error ? e.message : e)));
  }, [id]);

  if (error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <Logo size={34} textClassName="text-3xl" />
        <p className="mt-6 max-w-md text-[#4A443B]">{error}</p>
        <a href="/" className="btn-orange mt-6 px-5 py-2 text-sm">Go home</a>
      </main>
    );
  }
  if (!session || !comments || !ownerToken) {
    return <main className="flex min-h-screen items-center justify-center text-[#94897A]">Opening the draft…</main>;
  }

  const saveDoc = async (doc: PMNode, opts?: { keepalive?: boolean }) => {
    const r = await fetch(`/api/sessions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-owner-token": ownerToken },
      body: JSON.stringify({ doc }),
      keepalive: opts?.keepalive,
    });
    if (!r.ok) throw new Error("save failed");
  };

  const push = async (editor: { getJSON: () => unknown }, force: boolean) => {
    const conn = getConnection();
    if (!conn) {
      setPushState("error");
      setPushError("Connect your Substack on the home page first. Pushing needs your session cookie.");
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

  const toggleHistory = async () => {
    if (showHistory) {
      setShowHistory(false);
      return;
    }
    setHistoryError(null);
    setShowHistory(true);
    try {
      const r = await fetch(`/api/sessions/${id}/versions`, { headers: { "x-owner-token": ownerToken } });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? r.statusText);
      setVersions(body.versions ?? []);
    } catch (e) {
      // Surface the failure: an empty modal reads as "history is broken".
      setHistoryError(String(e instanceof Error ? e.message : e));
      setVersions([]);
    }
  };

  const restoreVersion = async (v: VersionRow) => {
    if (!confirm(`Restore "${v.label}" from ${new Date(v.createdAt).toLocaleString()}? The current state is snapshotted first, so nothing is lost.`)) {
      return;
    }
    const r = await fetch(`/api/sessions/${id}/versions/${v.id}`, {
      method: "POST",
      headers: { "x-owner-token": ownerToken },
    });
    if (r.ok) {
      // Remount the editor with the restored document.
      window.location.reload();
    } else {
      toast((await r.json()).error ?? "Restore failed.", "error");
    }
  };

  return (
    <div>
      {pushError && (
        <div className="border-b border-red-100 bg-red-50 px-4 py-2 text-center text-sm text-red-700">{pushError}</div>
      )}

      {showHistory && (
        <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/20 p-4 pt-24" onClick={() => setShowHistory(false)}>
          <div
            className="w-full max-w-md rounded-lg border border-[#E1D8C5] bg-white p-5 shadow-[0_10px_30px_rgba(35,32,25,0.12)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-serif-post text-lg font-medium">Version history</h2>
              <button onClick={() => setShowHistory(false)} className="text-[#94897A] hover:text-[#232019]" aria-label="Close">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            {historyError ? (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                Couldn&apos;t load history: {historyError}
              </p>
            ) : versions.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#94897A]">Loading…</p>
            ) : (
              <ul className="max-h-96 divide-y divide-[#EDE6D6] overflow-y-auto">
                {versions.map((v, i) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{v.label}</p>
                      <p className="text-xs text-[#94897A]">{relTime(v.createdAt)}</p>
                    </div>
                    {i === 0 ? (
                      <span className="text-xs text-[#94897A]">latest</span>
                    ) : (
                      session.status === "open" && (
                        <button onClick={() => void restoreVersion(v)} className="btn-ghost px-3 py-1 text-xs">
                          Restore
                        </button>
                      )
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 border-t border-[#EDE6D6] pt-3 text-xs text-[#94897A]">
              Snapshots are taken when a session starts, about every 10 minutes while someone edits, before every
              push, and before every restore.
            </p>
          </div>
        </div>
      )}

      <ReviewEditor
        initialDoc={session.doc}
        title={session.draftTitle}
        comments={comments}
        userName="Author"
        role="owner"
        readOnly={session.status !== "open"}
        backHref="/"
        shareToken={session.shareToken}
        onSaveDoc={saveDoc}
        onAddComment={async (markId, body, parentId) => {
          const r = await fetch(`/api/p/${session.shareToken}/comments`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ markId, author: "Author", body, parentId }),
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
            <>
              <button onClick={() => void toggleHistory()} className="btn-ghost flex items-center gap-1.5 px-4 py-2 text-sm" title="Version history">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 8v4.5l3 2" /></svg> History
              </button>
              <span className="flex items-center gap-1.5 text-sm font-medium text-green-700"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5" /></svg>Pushed</span>
              <a
                href={`https://${session.subdomain}.substack.com/publish/post/${session.substackDraftId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-orange px-4 py-2 text-sm"
              >
                Open in Substack
              </a>
            </>
          ) : (
            <>
              <select
                value={editMode}
                onChange={(e) => {
                  const mode = e.target.value as "open" | "single";
                  setEditMode(mode);
                  void fetch(`/api/sessions/${id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json", "x-owner-token": ownerToken },
                    body: JSON.stringify({ editMode: mode }),
                  });
                }}
                className="btn-ghost cursor-pointer px-3 py-2 text-sm"
                title="Who can edit at the same time"
              >
                <option value="open">Everyone edits at once</option>
                <option value="single">One editor at a time</option>
              </select>
              <button onClick={() => void toggleHistory()} className="btn-ghost flex items-center gap-1.5 px-4 py-2 text-sm" title="Version history">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /><path d="M12 8v4.5l3 2" /></svg> History
              </button>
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
