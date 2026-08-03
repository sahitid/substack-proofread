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
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[#e6e6e6] bg-white">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <a href="/" className="wordmark text-2xl">
            Proofread<span className="dot">.</span>
          </a>
          <a href="/" className="text-sm text-[#6b6b6b] hover:text-[#1a1a1a]">
            ← Drafts
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8">
        <h1 className="text-[15px] font-semibold uppercase tracking-wide text-[#9b9b9b]">Settings</h1>

        {status?.configured && (
          <p className="mt-4 rounded-xl border border-[#e6e6e6] bg-[#fafafa] p-4 text-sm">
            Connected to <strong>{status.subdomain}.substack.com</strong> —{" "}
            {status.cookieOk ? (
              <span className="font-medium text-green-700">session cookie healthy ✓</span>
            ) : (
              <span className="text-red-600">session cookie expired — paste a fresh one below. ({status.error})</span>
            )}
          </p>
        )}

        <form onSubmit={save} className="mt-6 space-y-6">
          <div>
            <label className="block text-sm font-semibold">Publication subdomain</label>
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
                placeholder="yournewsletter"
                required
                className="w-56 rounded-lg border border-[#e6e6e6] px-3 py-2 outline-none focus:border-[#ff6719]"
              />
              <span className="text-[#6b6b6b]">.substack.com</span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold">Substack session cookie (connect.sid)</label>
            <textarea
              value={cookie}
              onChange={(e) => setCookie(e.target.value)}
              placeholder="s%3A…"
              rows={3}
              className="mt-1.5 w-full rounded-lg border border-[#e6e6e6] p-3 font-mono text-xs outline-none focus:border-[#ff6719]"
            />
            <details className="mt-2 text-sm text-[#454545]">
              <summary className="cursor-pointer font-medium">How to copy it (~30 seconds)</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Open <strong>substack.com</strong> in your browser while logged in.</li>
                <li>Open DevTools (⌘⌥I) → <strong>Application</strong> tab → <strong>Cookies</strong> → https://substack.com.</li>
                <li>Find the row named <code>connect.sid</code> and copy its <strong>Value</strong> (starts with <code>s%3A</code>).</li>
                <li>Paste it above. It&apos;s stored encrypted and only ever used server-side.</li>
              </ol>
              <p className="mt-2 text-xs text-[#9b9b9b]">
                This cookie grants full access to your Substack account — that&apos;s why this app is password-protected
                and single-owner. Substack expires it periodically; when drafts stop loading, come back here and paste a
                fresh one.
              </p>
            </details>
          </div>

          <div className="flex items-center gap-3">
            <button disabled={saving} className="btn-orange px-5 py-2 text-sm">
              {saving ? "Verifying…" : "Save & verify"}
            </button>
            {message && (
              <p className={"text-sm " + (message.includes("✓") ? "text-green-700" : "text-red-600")}>{message}</p>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
