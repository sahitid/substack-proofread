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
    <main className="mx-auto max-w-sm px-4 py-24">
      <h1 className="text-2xl font-bold">✍️ Substack Proofread</h1>
      <p className="mt-1 text-sm text-gray-500">Owner sign-in</p>
      <form onSubmit={submit} className="mt-6 flex gap-2">
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          className="flex-1 rounded-md border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800"
        />
        <button className="rounded-md bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700">
          Enter
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </main>
  );
}
