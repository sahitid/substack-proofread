"use client";

import { useState } from "react";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (r.ok) {
      window.location.href = "/";
    } else {
      setError("Wrong password");
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4">
      <div className="w-full max-w-sm text-center">
        <span className="wordmark text-4xl">
          Proofread<span className="dot">.</span>
        </span>
        <p className="mt-2 text-sm text-[#6b6b6b]">
          Google-Docs-style review for your Substack drafts.
        </p>
        <form onSubmit={submit} className="mt-8 space-y-3">
          <input
            type="password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Owner password"
            className="w-full rounded-full border border-[#e6e6e6] px-5 py-2.5 text-center outline-none focus:border-[#ff6719]"
          />
          <button className="btn-orange w-full px-5 py-2.5">Sign in</button>
        </form>
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      </div>
    </main>
  );
}
