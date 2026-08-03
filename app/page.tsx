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
  substackDraftId: number;
  shareToken: string;
  status: string;
  updatedAt: string;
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

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[#e6e6e6] bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <span className="wordmark text-2xl">
            Proofread<span className="dot">.</span>
          </span>
          <a href="/settings" className="text-sm text-[#6b6b6b] hover:text-[#1a1a1a]">
            Settings
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <h1 className="mb-1 text-[15px] font-semibold uppercase tracking-wide text-[#9b9b9b]">Your drafts</h1>
        <p className="mb-6 text-sm text-[#6b6b6b]">
          Send a draft for proofreading to get a link your friends can suggest edits and comment on — then pull
          everything back into Substack.
        </p>

        {error && <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}

        {!drafts && !error ? (
          <p className="py-12 text-center text-[#9b9b9b]">Loading your Substack drafts…</p>
        ) : drafts && drafts.length === 0 ? (
          <p className="py-12 text-center text-[#9b9b9b]">No drafts found on your publication.</p>
        ) : (
          <ul className="divide-y divide-[#efefef]">
            {(drafts ?? []).map((d) => {
              const draftSessions = sessions.filter((s) => s.substackDraftId === d.id);
              return (
                <li key={d.id} className="py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p
                        className="truncate text-[19px] font-bold leading-snug"
                        style={{ fontFamily: "var(--font-serif), Georgia, serif" }}
                      >
                        {d.draft_title || "Untitled"}
                      </p>
                      {d.draft_subtitle && <p className="mt-0.5 truncate text-sm text-[#6b6b6b]">{d.draft_subtitle}</p>}
                      {d.draft_updated_at && (
                        <p className="mt-1 text-xs text-[#9b9b9b]">
                          Updated{" "}
                          {new Date(d.draft_updated_at).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => void createSession(d.id)}
                      disabled={busyDraft === d.id}
                      className="btn-orange shrink-0 px-4 py-2 text-sm"
                    >
                      {busyDraft === d.id ? "Creating…" : "Send for proofreading"}
                    </button>
                  </div>

                  {draftSessions.length > 0 && (
                    <ul className="mt-3 space-y-2">
                      {draftSessions.map((s) => (
                        <li
                          key={s.id}
                          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[#fafafa] px-3 py-2 text-[13px]"
                        >
                          <span
                            className={
                              "rounded-full px-2 py-0.5 text-[11px] font-semibold " +
                              (s.status === "open" ? "bg-[#fff0e8] text-[#d4551a]" : "bg-green-50 text-green-700")
                            }
                          >
                            {s.status === "open" ? "REVIEW OPEN" : "PUSHED"}
                          </span>
                          <a href={`/review/${s.id}`} className="font-semibold text-[#1a1a1a] hover:underline">
                            Review &amp; push back
                          </a>
                          <button onClick={() => copyLink(s.shareToken)} className="text-[#6b6b6b] hover:underline">
                            {copied === s.shareToken ? "Copied!" : "Copy share link"}
                          </button>
                          <button onClick={() => void deleteSession(s.id)} className="text-[#9b9b9b] hover:text-red-600">
                            Delete
                          </button>
                          <span className="ml-auto text-[11px] text-[#9b9b9b]">
                            active {new Date(s.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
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
    </div>
  );
}
