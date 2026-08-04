"use client";

import { useEffect, useState } from "react";

/**
 * Minimal toast system: call toast("message") from anywhere; <Toaster />
 * (mounted once in the root layout) renders the stack. No context needed,
 * just a window event, so server components can include the mount point.
 */

type ToastMsg = { id: number; text: string; tone: "info" | "error" };

export function toast(text: string, tone: "info" | "error" = "info") {
  window.dispatchEvent(new CustomEvent("sp-toast", { detail: { text, tone } }));
}

let nextId = 1;

export default function Toaster() {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  useEffect(() => {
    const onToast = (e: Event) => {
      const { text, tone } = (e as CustomEvent).detail as { text: string; tone: "info" | "error" };
      const id = nextId++;
      setToasts((t) => [...t, { id, text, tone }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
    };
    window.addEventListener("sp-toast", onToast);
    return () => window.removeEventListener("sp-toast", onToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={
            "pointer-events-auto max-w-md rounded-lg px-4 py-2 text-sm font-medium shadow-[0_6px_20px_rgba(35,32,25,0.18)] " +
            (t.tone === "error"
              ? "bg-red-600 text-white"
              : "bg-[#241812] text-[#f7f1e8]")
          }
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
