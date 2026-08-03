"use client";

/**
 * The author's Substack connection lives ONLY in their browser.
 * It is sent with individual API requests (draft list, pull, push) and the
 * server never stores it.
 */

export type Connection = { subdomain: string; connectSid: string };

export type MySession = {
  id: string;
  ownerToken: string;
  title: string | null;
  draftId: number;
  createdAt: string;
  shareToken: string;
};

const CONN_KEY = "sp_connection";
const SESSIONS_KEY = "sp_my_sessions";

export function getConnection(): Connection | null {
  try {
    const raw = localStorage.getItem(CONN_KEY);
    return raw ? (JSON.parse(raw) as Connection) : null;
  } catch {
    return null;
  }
}

export function saveConnection(conn: Connection): void {
  localStorage.setItem(CONN_KEY, JSON.stringify(conn));
}

export function clearConnection(): void {
  localStorage.removeItem(CONN_KEY);
}

export function getMySessions(): MySession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    return raw ? (JSON.parse(raw) as MySession[]) : [];
  } catch {
    return [];
  }
}

export function rememberSession(s: MySession): void {
  const all = getMySessions().filter((x) => x.id !== s.id);
  all.unshift(s);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(all.slice(0, 50)));
}

export function forgetSession(id: string): void {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(getMySessions().filter((x) => x.id !== id)));
}

export function getOwnerToken(id: string): string | null {
  return getMySessions().find((x) => x.id === id)?.ownerToken ?? null;
}
