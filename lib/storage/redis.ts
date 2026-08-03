import { Redis } from "@upstash/redis";
import type { CommentRow, ProofreadStorage, SessionRow, SessionSummary, SettingsRow } from "./types";
import type { PMNode } from "@/lib/editor/convert";

/**
 * Upstash Redis adapter (HTTP-based — serverless friendly).
 * Provision via Vercel Marketplace; it injects KV_REST_API_URL/KV_REST_API_TOKEN
 * (legacy Vercel KV names) or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN.
 *
 * Layout:
 *   sp:settings                 -> SettingsRow JSON
 *   sp:session:<id>             -> SessionRow JSON
 *   sp:token:<shareToken>       -> session id
 *   sp:sessions                 -> set of session ids
 *   sp:comments:<sessionId>     -> hash commentId -> CommentRow JSON
 */

let client: Redis | null = null;

function redis(): Redis {
  if (!client) {
    const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token) throw new Error("Upstash Redis env vars missing (KV_REST_API_URL / KV_REST_API_TOKEN)");
    client = new Redis({ url, token });
  }
  return client;
}

// @upstash/redis auto-deserializes JSON values.
const asObj = <T>(v: unknown): T | null => (v == null ? null : (v as T));

export const redisStorage: ProofreadStorage = {
  async getSettings() {
    return asObj<SettingsRow>(await redis().get("sp:settings"));
  },

  async saveSettings({ subdomain, cookieCiphertext }) {
    const existing = await this.getSettings();
    const row: SettingsRow = {
      subdomain,
      cookieCiphertext: cookieCiphertext ?? existing?.cookieCiphertext ?? null,
    };
    await redis().set("sp:settings", row);
  },

  async createSession(s) {
    const now = new Date().toISOString();
    const row: SessionRow = {
      id: s.id,
      substackDraftId: s.substackDraftId,
      draftTitle: s.draftTitle,
      shareToken: s.shareToken,
      doc: s.doc,
      originalDoc: s.originalDoc,
      status: "open",
      createdAt: now,
      updatedAt: now,
      pushedAt: null,
    };
    await Promise.all([
      redis().set(`sp:session:${s.id}`, row),
      redis().set(`sp:token:${s.shareToken}`, s.id),
      redis().sadd("sp:sessions", s.id),
    ]);
  },

  async getSession(id) {
    return asObj<SessionRow>(await redis().get(`sp:session:${id}`));
  },

  async getSessionByToken(token) {
    const id = asObj<string>(await redis().get(`sp:token:${token}`));
    return id ? this.getSession(id) : null;
  },

  async listSessions() {
    const ids = await redis().smembers("sp:sessions");
    if (ids.length === 0) return [];
    const rows = await Promise.all(ids.map((id) => this.getSession(id)));
    return rows
      .filter((r): r is SessionRow => r !== null)
      .map(({ id, substackDraftId, shareToken, status, createdAt, updatedAt }): SessionSummary => ({
        id,
        substackDraftId,
        shareToken,
        status,
        createdAt,
        updatedAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async updateSessionDoc(id, doc: PMNode) {
    const row = await this.getSession(id);
    if (!row) throw new Error("session not found");
    await redis().set(`sp:session:${id}`, { ...row, doc, updatedAt: new Date().toISOString() });
  },

  async markSessionPushed(id) {
    const row = await this.getSession(id);
    if (!row) throw new Error("session not found");
    const now = new Date().toISOString();
    await redis().set(`sp:session:${id}`, { ...row, status: "pushed", pushedAt: now, updatedAt: now });
  },

  async deleteSession(id) {
    const row = await this.getSession(id);
    await Promise.all([
      redis().del(`sp:session:${id}`),
      redis().del(`sp:comments:${id}`),
      redis().srem("sp:sessions", id),
      row ? redis().del(`sp:token:${row.shareToken}`) : Promise.resolve(0),
    ]);
  },

  async addComment(c) {
    await redis().hset(`sp:comments:${c.sessionId}`, { [c.id]: c });
  },

  async listComments(sessionId) {
    const all = await redis().hgetall(`sp:comments:${sessionId}`);
    if (!all) return [];
    return Object.values(all)
      .map((v) => v as CommentRow)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async setCommentResolved(sessionId, commentId, resolved) {
    const raw = await redis().hget(`sp:comments:${sessionId}`, commentId);
    const row = asObj<CommentRow>(raw);
    if (!row) throw new Error("comment not found");
    await redis().hset(`sp:comments:${sessionId}`, { [commentId]: { ...row, resolved } });
  },
};
