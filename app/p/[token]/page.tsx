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
      <main className="mx-auto max-w-lg p-12 text-center">
        <h1 className="text-xl font-bold">Link not found</h1>
        <p className="mt-2 text-gray-500">This proofread link is invalid or has been reset. Ask the author for a fresh one.</p>
      </main>
    );
  }
  if (!data) return <main className="p-12 text-center text-gray-500">Loading draft…</main>;

  if (!confirmedName) {
    return (
      <main className="mx-auto max-w-md p-12">
        <h1 className="text-2xl font-bold">You&apos;ve been asked to proofread</h1>
        <p className="mt-1 text-gray-600 dark:text-gray-300">&ldquo;{data.title ?? "Untitled draft"}&rdquo;</p>
        <p className="mt-4 text-sm text-gray-500">What should your suggestions and comments be signed as?</p>
        <form
          className="mt-2 flex gap-2"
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
            className="flex-1 rounded-md border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800"
          />
          <button className="rounded-md bg-amber-500 px-4 py-2 font-medium text-white hover:bg-amber-600">
            Start
          </button>
        </form>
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
