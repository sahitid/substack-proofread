import { randomUUID } from "crypto";
import { Redis } from "@upstash/redis";
import type { CommentRow, PresenceRow, ProofreadStorage, SessionRow, VersionMeta } from "./types";
import type { PMNode } from "@/lib/editor/convert";

/**
 * Upstash Redis adapter (HTTP-based — serverless friendly).
 * Provision via Vercel Marketplace; it injects KV_REST_API_URL/KV_REST_API_TOKEN
 * (legacy Vercel KV names) or UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN.
 *
 * Layout:
 *   sp:session:<id>             -> SessionRow JSON
 *   sp:token:<shareToken>       -> session id
 *   sp:comments:<sessionId>     -> hash commentId -> CommentRow JSON
 *   sp:rl:<key>                 -> rate-limit counters (with TTL)
 *
 * Substack credentials are NEVER stored here — they live in the author's
 * browser and only transit individual API requests.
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

/** Sessions expire after 60 days of inactivity — this is a review tool, not an archive. */
const SESSION_TTL_SECONDS = 60 * 24 * 60 * 60;

export const redisStorage: ProofreadStorage = {
  async createSession(s) {
    const now = new Date().toISOString();
    const row: SessionRow = { ...s, status: "open", createdAt: now, updatedAt: now, pushedAt: null };
    await Promise.all([
      redis().set(`sp:session:${s.id}`, row, { ex: SESSION_TTL_SECONDS }),
      redis().set(`sp:token:${s.shareToken}`, s.id, { ex: SESSION_TTL_SECONDS }),
      redis().set(`sp:draft:${s.subdomain}:${s.substackDraftId}`, s.id, { ex: SESSION_TTL_SECONDS }),
    ]);
  },

  async findSessionByDraft(subdomain, draftId) {
    const id = asObj<string>(await redis().get(`sp:draft:${subdomain}:${draftId}`));
    if (!id) return null;
    const session = await this.getSession(id);
    if (!session) {
      await redis().del(`sp:draft:${subdomain}:${draftId}`); // stale index
      return null;
    }
    return session;
  },

  async setEditMode(id, mode) {
    const row = await this.getSession(id);
    if (!row) throw new Error("session not found");
    await redis().set(`sp:session:${id}`, { ...row, editMode: mode }, { ex: SESSION_TTL_SECONDS });
  },

  async touchPresence(sessionId, name) {
    const key = `sp:presence:${sessionId}`;
    const existing = asObj<PresenceRow>(await redis().hget(key, name));
    const now = new Date().toISOString();
    await redis().hset(key, { [name]: { name, firstSeen: existing?.firstSeen ?? now, lastActive: now } });
    await redis().expire(key, 120);
  },

  async listPresence(sessionId) {
    const all = await redis().hgetall(`sp:presence:${sessionId}`);
    if (!all) return [];
    const cutoff = Date.now() - 40_000;
    return Object.values(all)
      .map((v) => v as PresenceRow)
      .filter((p) => new Date(p.lastActive).getTime() > cutoff)
      .sort((a, b) => a.firstSeen.localeCompare(b.firstSeen));
  },

  async getSession(id) {
    return asObj<SessionRow>(await redis().get(`sp:session:${id}`));
  },

  async getSessionByToken(token) {
    const id = asObj<string>(await redis().get(`sp:token:${token}`));
    return id ? this.getSession(id) : null;
  },

  async updateSessionDoc(id, doc: PMNode) {
    const row = await this.getSession(id);
    if (!row) throw new Error("session not found");
    const updated = { ...row, doc, updatedAt: new Date().toISOString() };
    await Promise.all([
      redis().set(`sp:session:${id}`, updated, { ex: SESSION_TTL_SECONDS }),
      redis().expire(`sp:token:${row.shareToken}`, SESSION_TTL_SECONDS),
      redis().expire(`sp:comments:${id}`, SESSION_TTL_SECONDS),
    ]);
  },

  async markSessionPushed(id) {
    const row = await this.getSession(id);
    if (!row) throw new Error("session not found");
    const now = new Date().toISOString();
    await redis().set(
      `sp:session:${id}`,
      { ...row, status: "pushed", pushedAt: now, updatedAt: now },
      { ex: SESSION_TTL_SECONDS },
    );
  },

  async deleteSession(id) {
    const [row, versions] = await Promise.all([this.getSession(id), this.listVersions(id)]);
    await Promise.all([
      redis().del(`sp:session:${id}`),
      redis().del(`sp:comments:${id}`),
      redis().del(`sp:vmeta:${id}`),
      redis().del(`sp:presence:${id}`),
      redis().del(`sp:done:${id}`),
      ...versions.map((v) => redis().del(`sp:vdoc:${id}:${v.id}`)),
      row ? redis().del(`sp:token:${row.shareToken}`) : Promise.resolve(0),
      row ? redis().del(`sp:draft:${row.subdomain}:${row.substackDraftId}`) : Promise.resolve(0),
    ]);
  },

  async addComment(c) {
    await redis().hset(`sp:comments:${c.sessionId}`, { [c.id]: c });
    await redis().expire(`sp:comments:${c.sessionId}`, SESSION_TTL_SECONDS);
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

  async addVersion(sessionId, label, doc) {
    const meta: VersionMeta = {
      id: randomUUID(),
      label,
      createdAt: new Date().toISOString(),
    };
    // hset must land before expire: expiring a key that does not exist yet
    // is a no-op, which would leave the metadata hash without a TTL.
    await Promise.all([
      redis().hset(`sp:vmeta:${sessionId}`, { [meta.id]: meta }),
      redis().set(`sp:vdoc:${sessionId}:${meta.id}`, doc, { ex: SESSION_TTL_SECONDS }),
    ]);
    await redis().expire(`sp:vmeta:${sessionId}`, SESSION_TTL_SECONDS);
    // Cap history at 15 snapshots; drop the oldest beyond that.
    const all = await this.listVersions(sessionId);
    const excess = all.slice(15);
    if (excess.length > 0) {
      await Promise.all([
        redis().hdel(`sp:vmeta:${sessionId}`, ...excess.map((v) => v.id)),
        ...excess.map((v) => redis().del(`sp:vdoc:${sessionId}:${v.id}`)),
      ]);
    }
  },

  async listVersions(sessionId) {
    const all = await redis().hgetall(`sp:vmeta:${sessionId}`);
    if (!all) return [];
    return Object.values(all)
      .map((v) => v as VersionMeta)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async getVersionDoc(sessionId, versionId) {
    return asObj<PMNode>(await redis().get(`sp:vdoc:${sessionId}:${versionId}`));
  },

  async markDone(sessionId, name) {
    const key = `sp:done:${sessionId}`;
    await redis().hset(key, { [name]: new Date().toISOString() });
    await redis().expire(key, SESSION_TTL_SECONDS);
  },

  async listDone(sessionId) {
    const all = await redis().hgetall(`sp:done:${sessionId}`);
    return all ? Object.keys(all) : [];
  },

  async bumpCounter(key, windowSeconds) {
    const k = `sp:rl:${key}`;
    const count = await redis().incr(k);
    if (count === 1) await redis().expire(k, windowSeconds);
    return count;
  },
};
