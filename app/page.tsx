"use client";

import { useCallback, useEffect, useState } from "react";
import Demo, { DemoSteps } from "@/components/Demo";
import Features from "@/components/Features";
import Logo from "@/components/Logo";
import { toast } from "@/components/Toast";
import {
  clearConnection,
  forgetSession,
  getConnection,
  getMySessions,
  rememberSession,
  saveConnection,
  type Connection,
  type MySession,
} from "@/lib/client/connection";

type DraftRow = {
  id: number;
  draft_title: string | null;
  draft_subtitle: string | null;
  draft_updated_at: string | null;
  is_published: boolean;
  post_date: string | null;
  type: string | null;
  audience: string | null;
  email_sent_at: string | null;
  comment_count: number | null;
  reaction_count: number | null;
};

const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;

function DraftBadges({ d }: { d: DraftRow }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {d.is_published ? (
        <span className="rounded-[4px] bg-[#E7EFE4] px-2 py-0.5 text-[11px] font-semibold text-[#2E7A44]">
          PUBLISHED{shortDate(d.post_date ?? d.email_sent_at) ? ` · ${shortDate(d.post_date ?? d.email_sent_at)}` : ""}
        </span>
      ) : (
        <span className="rounded-[4px] bg-[#FBEEE1] px-2 py-0.5 text-[11px] font-semibold text-[#d4551a]">DRAFT</span>
      )}
      {d.type && d.type !== "newsletter" && (
        <span className="rounded-[4px] bg-[#F4EEE1] px-2 py-0.5 text-[11px] font-medium text-[#5E574B]">
          {d.type.toUpperCase()}
        </span>
      )}
      {d.audience === "only_paid" && (
        <span className="rounded-[4px] bg-[#F4EEE1] px-2 py-0.5 text-[11px] font-medium text-[#5E574B]">PAID ONLY</span>
      )}
    </span>
  );
}

function DraftMeta({ d }: { d: DraftRow }) {
  const parts: string[] = [];
  if (d.draft_updated_at) parts.push(`Edited ${shortDate(d.draft_updated_at)}`);
  if (d.is_published && typeof d.reaction_count === "number") parts.push(`${d.reaction_count} likes`);
  if (d.is_published && typeof d.comment_count === "number") parts.push(`${d.comment_count} comments`);
  if (parts.length === 0) return null;
  return <p className="mt-1 text-xs text-[#94897A]">{parts.join(" · ")}</p>;
}

export default function Home() {
  const [conn, setConn] = useState<Connection | null>(null);
  const [hydrated, setHydrated] = useState(false);
  /** Connected users can browse the marketing page without logging out. */
  const [showLanding, setShowLanding] = useState(false);

  useEffect(() => {
    setConn(getConnection());
    setHydrated(true);
  }, []);

  const scrollToLogin = () => {
    const el = document.getElementById("connect");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    // Environments with smooth scrolling disabled silently ignore the call
    // above; jump instantly if we didn't move.
    setTimeout(() => {
      if (el && el.getBoundingClientRect().top > window.innerHeight) {
        el.scrollIntoView({ behavior: "instant", block: "start" });
      }
    }, 500);
  };

  // Before hydration we render the landing page so the first paint (and
  // crawlers) see real content; connected users swap to their drafts as
  // soon as the client reads the stored connection.
  const viewingLanding = !hydrated || !conn || showLanding;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[#E1D8C5] bg-[#FAF6EB]">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          {/* The logo always goes home to the landing page, staying logged in. */}
          <button
            onClick={() => {
              setShowLanding(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="cursor-pointer"
            title="Home"
          >
            <Logo />
          </button>

          {conn ? (
            <div className="flex items-center gap-2">
              {viewingLanding ? (
                <button onClick={() => setShowLanding(false)} className="btn-orange px-4 py-2 text-sm">
                  Your drafts
                </button>
              ) : (
                <span className="hidden text-sm text-[#94897A] sm:inline">{conn.subdomain}.substack.com</span>
              )}
              <button
                onClick={() => {
                  clearConnection();
                  setConn(null);
                  setShowLanding(false);
                }}
                className="text-sm text-[#5E574B] hover:text-[#232019]"
              >
                Log out
              </button>
            </div>
          ) : (
            <button onClick={scrollToLogin} className="btn-orange px-4 py-2 text-sm">
              Log in
            </button>
          )}
        </div>
      </header>

      {viewingLanding ? (
        <Landing
          onConnected={(c) => {
            setConn(c);
            setShowLanding(false);
          }}
          connectedAs={conn?.subdomain ?? null}
          onBackToDrafts={() => setShowLanding(false)}
        />
      ) : (
        <Workspace conn={conn!} />
      )}

      <footer className="border-t border-[#E9E1D0] py-6 text-center text-sm text-[#94897A]">
        made with <span className="mx-0.5">🧡</span> by a{" "}
        <a
          href="https://sahiti.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-[#5E574B] underline decoration-[#ff6719] underline-offset-4 hover:text-[#232019]"
        >
          storyteller
        </a>
      </footer>
    </div>
  );
}

/* ── Public landing + connect ─────────────────────────────────── */

/** A proofreader's insertion loop, drawn by hand, swooping down toward the demo. */
function HeroLoop() {
  return (
    <svg
      viewBox="0 0 240 200"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute right-10 top-36 hidden w-48 text-[#232019] opacity-60 lg:block"
    >
      <path
        d="M216 14 C 172 42, 124 58, 120 94 C 117 124, 158 132, 161 105 C 164 80, 120 74, 90 100 C 63 124, 52 152, 46 182"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M46 182 l-3 -13 M46 182 l12 -7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function Landing({
  onConnected,
  connectedAs,
  onBackToDrafts,
}: {
  onConnected: (c: Connection) => void;
  connectedAs?: string | null;
  onBackToDrafts?: () => void;
}) {
  const [subdomain, setSubdomain] = useState("");
  const [cookie, setCookie] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const clean = subdomain.replace(/^https?:\/\//, "").replace(/\.substack\.com.*$/, "").trim();
      const r = await fetch("/api/substack/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subdomain: clean, connectSid: cookie.trim() }),
      });
      if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
      const c = { subdomain: clean, connectSid: cookie.trim() };
      saveConnection(c);
      onConnected(c);
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6">
      {/* Editorial hero: ink on paper, one italic accent, a proofreader's loop */}
      <section className="relative pb-12 pt-14 sm:pb-16 sm:pt-24">
        <HeroLoop />
        <h1 className="font-serif-post max-w-3xl text-[44px] font-medium leading-[1.06] tracking-tight sm:text-[74px]">
          Get your Substack draft <em className="doodle">proofread</em>.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#5E574B]">
          Share a link. Friends suggest edits and leave comments, just like Google Docs. Pull it all
          back into Substack with footnotes, headers, and images intact.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {connectedAs ? (
            <button onClick={onBackToDrafts} className="btn-orange px-6 py-2.5">
              Go to your drafts
            </button>
          ) : (
            <a href="#connect" className="btn-orange inline-block px-6 py-2.5">
              Log in with Substack
            </a>
          )}
          <a href="#demo" className="btn-ghost inline-block px-6 py-2.5">
            See it in action
          </a>
        </div>
      </section>

      <hr className="rule" />

      <section id="demo" className="scroll-mt-20 py-12 sm:py-16">
        <Demo />
      </section>

      <div className="mx-auto max-w-3xl">
        <hr className="rule" />
        <section className="py-12 sm:py-14">
          <DemoSteps />
        </section>

        <Features />

      <section id="connect" className="mx-auto max-w-md scroll-mt-20 pb-20">
        {connectedAs ? (
          <div className="rounded-lg border border-[#F0A878] bg-white p-5 text-center">
            <p className="font-semibold">
              You&apos;re logged in as {connectedAs}.substack.com
            </p>
            <button onClick={onBackToDrafts} className="btn-orange mt-3 px-5 py-2 text-sm">
              Go to your drafts
            </button>
          </div>
        ) : (
        <form onSubmit={connect} className="rounded-lg border border-[#E1D8C5] bg-white p-5">
          <p className="font-semibold">Log in with Substack</p>
          <p className="mt-1 text-sm text-[#5E574B]">
            No account to create. Your publication plus your Substack session is all we need.
          </p>
          <div className="mt-3 flex items-center gap-1.5">
            <input
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              placeholder="yournewsletter"
              required
              className="min-w-0 flex-1 rounded-lg border border-[#E1D8C5] px-3 py-2 outline-none focus:border-[#ff6719]"
            />
            <span className="text-sm text-[#5E574B]">.substack.com</span>
          </div>
          <textarea
            value={cookie}
            onChange={(e) => setCookie(e.target.value)}
            placeholder="substack.sid cookie value (starts with s%3A…)"
            required
            rows={2}
            className="mt-2 w-full rounded-lg border border-[#E1D8C5] p-3 font-mono text-xs outline-none focus:border-[#ff6719]"
          />
          <button disabled={busy} className="btn-orange mt-3 w-full py-2.5">
            {busy ? "Logging in…" : "Log in"}
          </button>
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

          <details className="mt-4 text-sm text-[#4A443B]">
            <summary className="cursor-pointer font-medium">Where do I find the cookie? (~30 seconds)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open <strong>substack.com</strong> while logged in.</li>
              <li>DevTools (⌘⌥I) → <strong>Application</strong> → <strong>Cookies</strong> → https://substack.com.</li>
              <li>
                Copy the <strong>Value</strong> of the <code>substack.sid</code> row (called{" "}
                <code>connect.sid</code> on older accounts). It starts with <code>s%3A</code>.
              </li>
            </ol>
          </details>
          <p className="mt-3 flex gap-2 border-t border-[#EDE6D6] pt-3 text-xs leading-relaxed text-[#94897A]">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
            <span>Your cookie is saved only in this browser and sent per-request to fetch or update your drafts.
            Our servers never store it. This uses Substack&apos;s unofficial API, which works today but could
            break if Substack changes things.</span>
          </p>
        </form>
        )}
      </section>
      </div>
    </main>
  );
}

/* ── Connected workspace: drafts + my review sessions ─────────── */

function Workspace({ conn }: { conn: Connection }) {
  const [drafts, setDrafts] = useState<DraftRow[] | null>(null);
  const [sessions, setSessions] = useState<MySession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyDraft, setBusyDraft] = useState<number | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const [activity, setActivity] = useState<Record<string, { openComments: number; othersHere: string[]; doneReviewers?: string[] }>>({});

  const load = useCallback(() => {
    const mine = getMySessions();
    setSessions(mine);
    if (mine.length > 0) {
      fetch("/api/sessions/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessions: mine.map((s) => ({ id: s.id, ownerToken: s.ownerToken })) }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.activity && setActivity(d.activity))
        .catch(() => {});
    }
    fetch("/api/substack/drafts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(conn),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
        return r.json();
      })
      .then((d) => setDrafts(Array.isArray(d.drafts) ? d.drafts : []))
      .catch((e) => setError(String(e instanceof Error ? e.message : e)));
  }, [conn]);

  useEffect(load, [load]);

  const createSession = async (draft: DraftRow) => {
    setBusyDraft(draft.id);
    try {
      const r = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...conn, draftId: draft.id }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? r.statusText);
      rememberSession({
        id: body.id,
        ownerToken: body.ownerToken,
        shareToken: body.shareToken,
        title: body.title ?? draft.draft_title,
        draftId: draft.id,
        createdAt: new Date().toISOString(),
      });
      setSessions(getMySessions());
      if (body.existing) {
        toast("This draft already had a review link, so it was restored here. You can review or end it below.");
      }
    } catch (e) {
      toast(String(e instanceof Error ? e.message : e), "error");
    } finally {
      setBusyDraft(null);
    }
  };

  const deleteSession = async (s: MySession) => {
    if (!confirm("End this review session? The share link stops working and unsynced suggestions are lost.")) return;
    await fetch(`/api/sessions/${s.id}`, { method: "DELETE", headers: { "x-owner-token": s.ownerToken } });
    forgetSession(s.id);
    setSessions(getMySessions());
  };

  const copyLink = (s: MySession) => {
    void navigator.clipboard.writeText(`${window.location.origin}/p/${s.shareToken}`);
    setCopied(s.id);
    setTimeout(() => setCopied(null), 1500);
  };

  const [view, setView] = useState<"list" | "tiles">("list");
  useEffect(() => {
    const saved = localStorage.getItem("sp_view");
    if (saved === "tiles" || saved === "list") setView(saved);
  }, []);
  const switchView = (v: "list" | "tiles") => {
    setView(v);
    localStorage.setItem("sp_view", v);
  };

  const sessionForDraft = (draftId: number) => sessions.find((s) => s.draftId === draftId);

  const DraftActions = ({ d, s }: { d: DraftRow; s: MySession | undefined }) => (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {s ? (
        <>
          <a href={`/review/${s.id}#${s.ownerToken}`} className="btn-orange px-3.5 py-1.5 text-[13px]">
            Review
          </a>
          <button onClick={() => copyLink(s)} className="btn-ghost px-3 py-1.5 text-[13px]" title="Copy the link your friends use">
            {copied === s.id ? "Copied!" : "Copy link"}
          </button>
          <button
            onClick={() => void deleteSession(s)}
            className="btn-ghost px-3 py-1.5 text-[13px] !text-red-600 hover:!bg-red-50"
            title="End this review session; the share link stops working"
          >
            End
          </button>
        </>
      ) : (
        <button
          onClick={() => void createSession(d)}
          disabled={busyDraft === d.id}
          className="btn-ghost px-3.5 py-1.5 text-[13px]"
        >
          {busyDraft === d.id ? "Creating…" : "Send for proofreading"}
        </button>
      )}
    </div>
  );

  const ActiveChip = ({ s }: { s: MySession }) => {
    const a = activity[s.id];
    const extras: string[] = [];
    if (a && a.openComments > 0) extras.push(`${a.openComments} comment${a.openComments === 1 ? "" : "s"}`);
    if (a && a.othersHere.length > 0) extras.push(`${a.othersHere[0]}${a.othersHere.length > 1 ? ` +${a.othersHere.length - 1}` : ""} here now`);
    if (a?.doneReviewers?.length) extras.push(`${a.doneReviewers[0]}${a.doneReviewers.length > 1 ? ` +${a.doneReviewers.length - 1}` : ""} done`);
    return (
      <span
        className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[4px] bg-[#FBEEE1] px-2 py-0.5 text-[11px] font-semibold text-[#d4551a]"
        title="Friends with the link can suggest edits right now"
      >
        <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff6719]" />
        REVIEW OPEN
        {extras.length > 0 && <span className="font-medium text-[#a8541f]">· {extras.join(" · ")}</span>}
      </span>
    );
  };

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      {error && <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!drafts && !error ? (
        <p className="py-10 text-center text-[#94897A]">Loading your Substack drafts…</p>
      ) : drafts && drafts.length === 0 ? (
        <p className="py-10 text-center text-[#94897A]">No posts found on your publication.</p>
      ) : (
        (() => {
          const unpublished = (drafts ?? []).filter((d) => !d.is_published);
          const published = (drafts ?? []).filter((d) => d.is_published);
          const orphanSessions = sessions.filter((s) => !(drafts ?? []).some((d) => d.id === s.draftId));
          return (
            <>
              <div className="mb-1 flex items-end justify-between gap-4 border-b border-[#E1D8C5] pb-3">
                <h2
                  className="font-serif-post text-[34px] font-medium leading-none tracking-tight"
                >
                  Your <em className="italic text-[#d4551a]">drafts</em>
                  {unpublished.length > 0 && (
                    <span className="ml-2 align-middle text-base font-normal not-italic text-[#94897A]">
                      {unpublished.length}
                    </span>
                  )}
                </h2>
                <div className="flex items-center gap-0.5 rounded-lg border border-[#E1D8C5] bg-white p-0.5" role="group" aria-label="View">
                  <button
                    onClick={() => switchView("list")}
                    className={"rounded-md px-2.5 py-1.5 transition-colors " + (view === "list" ? "bg-[#232019] text-white" : "text-[#94897A] hover:text-[#232019]")}
                    title="List view"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/></svg>
                  </button>
                  <button
                    onClick={() => switchView("tiles")}
                    className={"rounded-md px-2.5 py-1.5 transition-colors " + (view === "tiles" ? "bg-[#232019] text-white" : "text-[#94897A] hover:text-[#232019]")}
                    title="Tile view"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>
                  </button>
                </div>
              </div>

              {sessions.length === 0 && unpublished.length > 0 && (
                <div className="mt-5 border-l-2 border-[#ff6719] py-1 pl-4 text-sm text-[#4A443B]">
                  <span className="font-serif-post italic">New here? </span>
                  Pick a draft and hit <strong>Send for proofreading</strong> to get a link your friends can
                  suggest edits on. Nothing touches Substack until you push it back.
                </div>
              )}

              {unpublished.length === 0 && (
                <p className="py-6 text-sm text-[#94897A]">
                  No unpublished drafts right now. Start one on Substack and it will show up here.
                </p>
              )}

              <ul
                className={
                  view === "tiles"
                    ? "grid gap-4 pt-5 sm:grid-cols-2"
                    : "divide-y divide-[#E1D8C5]"
                }
              >
                {unpublished.map((d) => {
                  const s = sessionForDraft(d.id);
                  return view === "tiles" ? (
                    /* Tile: a real white card that sits on the cream page */
                    <li
                      key={d.id}
                      className={
                        "flex flex-col rounded-lg border bg-white p-5 transition-colors " +
                        (s ? "border-[#F0A878]" : "border-[#E1D8C5] hover:border-[#B5A88F]")
                      }
                    >
                      <div className="mb-2">{s ? <ActiveChip s={s} /> : <DraftBadges d={d} />}</div>
                      <p
                        className="font-serif-post line-clamp-2 text-[19px] font-bold leading-snug"
                        title={d.draft_title || "Untitled"}
                      >
                        {d.draft_title || "Untitled"}
                      </p>
                      {d.draft_subtitle && (
                        <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#5E574B]">{d.draft_subtitle}</p>
                      )}
                      <DraftMeta d={d} />
                      <div className="mt-auto pt-4">
                        <DraftActions d={d} s={s} />
                      </div>
                    </li>
                  ) : (
                    /* List: borderless editorial rows split by hairlines */
                    <li
                      key={d.id}
                      className={
                        "group flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between " +
                        (s ? "-mx-4 rounded-lg border-l-2 border-l-[#ff6719] bg-[#FDF8F0] px-4" : "")
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <p
                            className="font-serif-post min-w-0 truncate text-[19px] font-bold leading-snug"
                            title={d.draft_title || "Untitled"}
                          >
                            {d.draft_title || "Untitled"}
                          </p>
                          {s ? <ActiveChip s={s} /> : <DraftBadges d={d} />}
                        </div>
                        {d.draft_subtitle && <p className="mt-0.5 truncate text-sm text-[#5E574B]">{d.draft_subtitle}</p>}
                        <DraftMeta d={d} />
                      </div>
                      <DraftActions d={d} s={s} />
                    </li>
                  );
                })}
              </ul>

              {orphanSessions.length > 0 && (
                <section className="mt-10">
                  <h2
                    className="font-serif-post mb-3 border-b border-[#E1D8C5] pb-3 text-[24px] font-medium leading-none tracking-tight"
                  >
                    Sessions for <em className="italic">older drafts</em>
                  </h2>
                  <ul className="space-y-2">
                    {orphanSessions.map((s) => (
                      <li
                        key={s.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-[#F0A878] bg-[#FDF8F0] px-4 py-3 text-sm"
                      >
                        <ActiveChip s={s} />
                        <span
                          className="font-serif-post min-w-0 flex-1 truncate font-bold"
                        >
                          {s.title || "Untitled"}
                        </span>
                        <a href={`/review/${s.id}#${s.ownerToken}`} className="font-semibold text-[#d4551a] hover:underline">
                          Review proofread
                        </a>
                        <button onClick={() => copyLink(s)} className="text-[#5E574B] hover:underline">
                          {copied === s.id ? "Copied!" : "Copy link"}
                        </button>
                        <button onClick={() => void deleteSession(s)} className="text-[#94897A] hover:text-red-600">
                          End
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {published.length > 0 && (
                <details className="mt-10">
                  <summary
                    className="font-serif-post cursor-pointer border-b border-[#E1D8C5] pb-3 text-[24px] font-medium leading-none tracking-tight marker:text-[#c9b9a4]"
                  >
                    Already <em className="italic">published</em>
                    <span className="ml-2 align-middle text-sm font-normal not-italic text-[#94897A]">
                      {published.length}
                    </span>
                  </summary>
                  <p className="mt-2 text-xs text-[#ABA091]">
                    Already live. Proofreading only works on unpublished drafts, so edits can never touch a published
                    post by accident.
                  </p>
                  <ul className="mt-2 divide-y divide-[#E9E1D0]">
                    {published.map((d) => (
                      <li key={d.id} className="py-4 opacity-80">
                        <div className="flex flex-wrap items-center gap-2">
                          <p
                            className="font-serif-post truncate text-[17px] font-bold leading-snug"
                          >
                            {d.draft_title || "Untitled"}
                          </p>
                          <DraftBadges d={d} />
                        </div>
                        <DraftMeta d={d} />
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          );
        })()
      )}
    </main>
  );
}
