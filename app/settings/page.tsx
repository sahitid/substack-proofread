"use client";

import { useEffect, useState } from "react";

type Status = { configured: boolean; subdomain?: string; cookieOk?: boolean; error?: string };

export default function SettingsPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [subdomain, setSubdomain] = useState("");
  const [cookie, setCookie] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = "/login";
          throw new Error("unauthorized");
        }
        return r.json();
      })
      .then((s: Status) => {
        setStatus(s);
        if (s.subdomain) setSubdomain(s.subdomain);
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const r = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subdomain, connectSid: cookie || undefined }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? r.statusText);
      setMessage("Saved and verified ✓");
      setCookie("");
      setStatus({ configured: true, subdomain, cookieOk: true });
    } catch (err) {
      setMessage(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <a href="/" className="text-sm text-gray-500 hover:underline">← Back</a>
      <h1 className="mt-2 text-2xl font-bold">Settings</h1>

      {status?.configured && (
        <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm dark:bg-gray-800">
          Connected to <strong>{status.subdomain}.substack.com</strong> —{" "}
          {status.cookieOk ? (
            <span className="text-green-700 dark:text-green-400">session cookie healthy ✓</span>
          ) : (
            <span className="text-red-600">session cookie expired — paste a fresh one below. ({status.error})</span>
          )}
        </p>
      )}

      <form onSubmit={save} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium">Publication subdomain</label>
          <div className="mt-1 flex items-center gap-1">
            <input
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              placeholder="yournewsletter"
              required
              className="w-56 rounded-md border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800"
            />
            <span className="text-gray-500">.substack.com</span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium">Substack session cookie (connect.sid)</label>
          <textarea
            value={cookie}
            onChange={(e) => setCookie(e.target.value)}
            placeholder="s%3A..."
            rows={3}
            className="mt-1 w-full rounded-md border border-gray-300 p-2 font-mono text-xs dark:border-gray-600 dark:bg-gray-800"
          />
          <details className="mt-2 text-sm text-gray-600 dark:text-gray-300">
            <summary className="cursor-pointer font-medium">How to copy it (~30 seconds)</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open <strong>substack.com</strong> in your browser while logged in.</li>
              <li>Open DevTools (⌘⌥I) → <strong>Application</strong> tab → <strong>Cookies</strong> → https://substack.com.</li>
              <li>Find the row named <code>connect.sid</code> and copy its <strong>Value</strong> (starts with <code>s%3A</code>).</li>
              <li>Paste it above. It&apos;s stored encrypted and only ever used server-side.</li>
            </ol>
            <p className="mt-2 text-xs text-gray-500">
              This cookie grants full access to your Substack account — that&apos;s why this app is
              password-protected and single-owner. Substack expires it periodically; when drafts stop
              loading, come back here and paste a fresh one.
            </p>
          </details>
        </div>

        <button
          disabled={saving}
          className="rounded-md bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700 disabled:opacity-50"
        >
          {saving ? "Verifying…" : "Save & verify"}
        </button>
        {message && <p className={"text-sm " + (message.includes("✓") ? "text-green-700" : "text-red-600")}>{message}</p>}
      </form>
    </main>
  );
}
