"use client";

import { use, useEffect, useState } from "react";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import type { PMNode } from "@/lib/editor/convert";

type SessionPayload = {
  title: string | null;
  doc: PMNode;
  status: string;
  comments: CommentRow[];
};

export default function GuestReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [data, setData] = useState<SessionPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [confirmedName, setConfirmedName] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("sp_guest_name");
    if (saved) setConfirmedName(saved);
    fetch(`/api/p/${token}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json()).error ?? r.statusText);
        return r.json();
      })
      .then(setData)
      .catch((e) => setError(String(e)));
  }, [token]);

  if (error) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <span className="wordmark text-3xl">
          Proofread<span className="dot">.</span>
        </span>
        <h1 className="mt-6 text-xl font-bold">Link not found</h1>
        <p className="mt-2 max-w-sm text-[#6b6b6b]">
          This proofread link is invalid or has been reset. Ask the author for a fresh one.
        </p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="flex min-h-screen items-center justify-center text-[#9b9b9b]">Opening the draft…</main>
    );
  }

  if (!confirmedName) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <span className="wordmark text-3xl">
            Proofread<span className="dot">.</span>
          </span>
          <h1 className="mt-8 text-2xl font-bold" style={{ fontFamily: "var(--font-serif), Georgia, serif" }}>
            You&apos;ve been asked to proofread
          </h1>
          <p
            className="mt-2 text-lg italic text-[#454545]"
            style={{ fontFamily: "var(--font-serif), Georgia, serif" }}
          >
            &ldquo;{data.title ?? "Untitled draft"}&rdquo;
          </p>
          <p className="mt-6 text-sm text-[#6b6b6b]">What should your suggestions and comments be signed as?</p>
          <form
            className="mx-auto mt-3 flex max-w-xs gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              localStorage.setItem("sp_guest_name", name.trim());
              setConfirmedName(name.trim());
            }}
          >
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="min-w-0 flex-1 rounded-full border border-[#e6e6e6] px-4 py-2 outline-none focus:border-[#ff6719]"
            />
            <button className="btn-orange px-5 py-2">Start</button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <ReviewEditor
      initialDoc={data.doc}
      title={data.title}
      comments={data.comments}
      userName={confirmedName}
      role="guest"
      readOnly={data.status !== "open"}
      backHref={undefined}
      onSaveDoc={async (doc) => {
        const r = await fetch(`/api/p/${token}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ doc }),
        });
        if (!r.ok) throw new Error("save failed");
      }}
      onAddComment={async (markId, body) => {
        const r = await fetch(`/api/p/${token}/comments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ markId, author: confirmedName, body }),
        });
        if (!r.ok) return null;
        return (await r.json()).comment as CommentRow;
      }}
      onResolveComment={async (commentId, resolved) => {
        await fetch(`/api/p/${token}/comments`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ commentId, resolved }),
        });
      }}
    />
  );
}
