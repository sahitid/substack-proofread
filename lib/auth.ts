import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

/**
 * Single-owner auth: OWNER_PASSWORD env var, HMAC-signed session cookie.
 * Guests never authenticate — they access via unguessable share tokens.
 */

const COOKIE_NAME = "sp_owner";

function sessionToken(): string {
  const secret = process.env.COOKIE_ENCRYPTION_KEY;
  if (!secret) throw new Error("COOKIE_ENCRYPTION_KEY must be set");
  return createHmac("sha256", secret).update("owner-session-v1").digest("hex");
}

export function verifyPassword(password: string): boolean {
  const expected = process.env.OWNER_PASSWORD;
  if (!expected) throw new Error("OWNER_PASSWORD must be set");
  const a = Buffer.from(password);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function setOwnerCookie() {
  (await cookies()).set(COOKIE_NAME, sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
}

export async function isOwner(): Promise<boolean> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  return value === sessionToken();
}

/** Throws a Response-shaped error for route handlers. */
export async function requireOwner(): Promise<void> {
  if (!(await isOwner())) {
    throw new AuthError();
  }
}

export class AuthError extends Error {
  constructor() {
    super("unauthorized");
  }
}

export function authErrorResponse(e: unknown): Response | null {
  if (e instanceof AuthError) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}
