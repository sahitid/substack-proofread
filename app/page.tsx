"use client";

import { useCallback, useEffect, useState } from "react";

type DraftRow = {
  id: number;
  draft_title: string | null;
  draft_subtitle: string | null;
  draft_updated_at: string | null;
};

type SessionRow = {
  id: string;
  substack_draft_id: number;
  share_token: string;
  status: string;
  updated_at: string;
};

export default function Dashboard() {
  const [drafts, setDrafts] = useState<DraftRow[] | null>(null);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyDraft, setBusyDraft] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/drafts")
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = "/login";
          throw new Error("unauthorized");
        }
        if (r.status === 409) {
          window.location.href = "/settings";
          throw new Error("not configured");
        }
        if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
        return r.json();
      })
      .then((d) => {
        setDrafts(d.drafts);
        setSessions(d.sessions);
      })
      .catch((e) => {
        if (!String(e).includes("unauthorized") && !String(e).includes("not configured")) setError(String(e));
      });
  }, []);

  useEffect(load, [load]);

  const createSession = async (draftId: number) => {
    setBusyDraft(draftId);
    try {
      const r = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
      load();
    } catch (e) {
      alert(String(e));
    } finally {
      setBusyDraft(null);
    }
  };

  const deleteSession = async (sessionId: string) => {
    if (!confirm("Delete this review session? The share link stops working and unsynced suggestions are lost.")) return;
    await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
    load();
  };

  const copyLink = (token: string) => {
    void navigator.clipboard.writeText(`${window.location.origin}/p/${token}`);
    setCopied(token);
    setTimeout(() => setCopied(null), 1500);
  };

  if (error) return <main className="p-12 text-center text-red-600">{error}</main>;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">✍️ Substack Proofread</h1>
        <a href="/settings" className="text-sm text-gray-500 hover:underline">Settings</a>
      </div>

      {!drafts ? (
        <p className="text-gray-500">Loading your Substack drafts…</p>
      ) : drafts.length === 0 ? (
        <p className="text-gray-500">No drafts found on your publication.</p>
      ) : (
        <ul className="space-y-3">
          {drafts.map((d) => {
            const draftSessions = sessions.filter((s) => s.substack_draft_id === d.id);
            return (
              <li key={d.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-900">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{d.draft_title || "Untitled"}</p>
                    {d.draft_subtitle && <p className="truncate text-sm text-gray-500">{d.draft_subtitle}</p>}
                    {d.draft_updated_at && (
                      <p className="text-xs text-gray-400">
                        Updated {new Date(d.draft_updated_at).toLocaleString()}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => void createSession(d.id)}
                    disabled={busyDraft === d.id}
                    className="shrink-0 rounded-md bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-50"
                  >
                    {busyDraft === d.id ? "Creating…" : "Send for proofreading"}
                  </button>
                </div>

                {draftSessions.length > 0 && (
                  <ul className="mt-3 space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                    {draftSessions.map((s) => (
                      <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
                        <span
                          className={
                            "rounded px-2 py-0.5 text-xs " +
                            (s.status === "open"
                              ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                              : "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300")
                          }
                        >
                          {s.status === "open" ? "review open" : "pushed"}
                        </span>
                        <a href={`/review/${s.id}`} className="font-medium text-orange-700 hover:underline dark:text-orange-400">
                          Review &amp; push back
                        </a>
                        <button onClick={() => copyLink(s.share_token)} className="text-gray-500 hover:underline">
                          {copied === s.share_token ? "Copied!" : "Copy share link"}
                        </button>
                        <button onClick={() => void deleteSession(s.id)} className="text-gray-400 hover:text-red-600 hover:underline">
                          Delete
                        </button>
                        <span className="text-xs text-gray-400">
                          last activity {new Date(s.updated_at).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
