import { timingSafeEqual } from "crypto";
import { storage, type SessionRow } from "@/lib/storage";

/** ~900KB cap keeps docs well under Upstash request limits and blocks abuse. */
const MAX_DOC_BYTES = 900_000;

export function docTooLarge(doc: unknown): boolean {
  return JSON.stringify(doc).length > MAX_DOC_BYTES;
}

export function tokensMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Owner auth: the x-owner-token header must match the session's ownerToken. */
export function requireOwner(req: Request, session: SessionRow): Response | null {
  const token = req.headers.get("x-owner-token");
  if (!token || !tokensMatch(token, session.ownerToken)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

export type Connection = { subdomain: string; connectSid: string };

/** Parse + sanity-check the author's in-flight Substack credentials (never stored). */
export function readConnection(body: Record<string, unknown>): Connection | null {
  const subdomain = typeof body.subdomain === "string" ? body.subdomain.trim() : "";
  const connectSid = typeof body.connectSid === "string" ? body.connectSid.trim() : "";
  if (!subdomain || !connectSid) return null;
  const clean = subdomain.replace(/^https?:\/\//, "").replace(/\.substack\.com.*$/, "");
  if (!/^[a-z0-9-]{1,63}$/i.test(clean)) return null;
  return { subdomain: clean, connectSid };
}

/** Per-IP sliding-window rate limit. Returns an error Response when exceeded. */
export async function rateLimit(req: Request, bucket: string, limit: number, windowSeconds: number): Promise<Response | null> {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  const count = await storage().bumpCounter(`${bucket}:${ip}`, windowSeconds);
  if (count > limit) {
    return Response.json({ error: "too many requests. Slow down and try again shortly." }, { status: 429 });
  }
  return null;
}
