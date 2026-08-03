import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { CommentRow, ProofreadStorage, SessionRow, SettingsRow } from "./types";

/** Original Postgres backend (tables in supabase/migrations/0001_init.sql). */

let client: SupabaseClient | null = null;

function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    client = createClient(url, serviceKey, { auth: { persistSession: false } });
  }
  return client;
}

type DbSession = {
  id: string;
  substack_draft_id: number;
  draft_title: string | null;
  share_token: string;
  doc: SessionRow["doc"];
  original_doc: SessionRow["originalDoc"];
  status: SessionRow["status"];
  created_at: string;
  updated_at: string;
  pushed_at: string | null;
};

const toSession = (d: DbSession): SessionRow => ({
  id: d.id,
  substackDraftId: d.substack_draft_id,
  draftTitle: d.draft_title,
  shareToken: d.share_token,
  doc: d.doc,
  originalDoc: d.original_doc,
  status: d.status,
  createdAt: d.created_at,
  updatedAt: d.updated_at,
  pushedAt: d.pushed_at,
});

type DbComment = {
  id: string;
  session_id: string;
  mark_id: string;
  author_name: string;
  body: string;
  resolved: boolean;
  created_at: string;
};

const toComment = (d: DbComment): CommentRow => ({
  id: d.id,
  sessionId: d.session_id,
  markId: d.mark_id,
  authorName: d.author_name,
  body: d.body,
  resolved: d.resolved,
  createdAt: d.created_at,
});

export const supabaseStorage: ProofreadStorage = {
  async getSettings(): Promise<SettingsRow | null> {
    const { data, error } = await db().from("settings").select("subdomain, cookie_ciphertext").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data ? { subdomain: data.subdomain, cookieCiphertext: data.cookie_ciphertext } : null;
  },

  async saveSettings({ subdomain, cookieCiphertext }) {
    const row: Record<string, unknown> = { id: 1, subdomain, updated_at: new Date().toISOString() };
    if (cookieCiphertext) row.cookie_ciphertext = cookieCiphertext;
    const { error } = await db().from("settings").upsert(row);
    if (error) throw error;
  },

  async createSession(s) {
    const { error } = await db().from("review_sessions").insert({
      id: s.id,
      substack_draft_id: s.substackDraftId,
      draft_title: s.draftTitle,
      share_token: s.shareToken,
      doc: s.doc,
      original_doc: s.originalDoc,
    });
    if (error) throw error;
  },

  async getSession(id) {
    const { data, error } = await db().from("review_sessions").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? toSession(data as DbSession) : null;
  },

  async getSessionByToken(token) {
    const { data, error } = await db().from("review_sessions").select("*").eq("share_token", token).maybeSingle();
    if (error) throw error;
    return data ? toSession(data as DbSession) : null;
  },

  async listSessions() {
    const { data, error } = await db()
      .from("review_sessions")
      .select("id, substack_draft_id, share_token, status, created_at, updated_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data as Omit<DbSession, "doc" | "original_doc" | "draft_title" | "pushed_at">[]).map((d) => ({
      id: d.id,
      substackDraftId: d.substack_draft_id,
      shareToken: d.share_token,
      status: d.status,
      createdAt: d.created_at,
      updatedAt: d.updated_at,
    }));
  },

  async updateSessionDoc(id, doc) {
    const { error } = await db()
      .from("review_sessions")
      .update({ doc, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
  },

  async markSessionPushed(id) {
    const now = new Date().toISOString();
    const { error } = await db()
      .from("review_sessions")
      .update({ status: "pushed", pushed_at: now, updated_at: now })
      .eq("id", id);
    if (error) throw error;
  },

  async deleteSession(id) {
    const { error } = await db().from("review_sessions").delete().eq("id", id);
    if (error) throw error;
  },

  async addComment(c) {
    const { error } = await db().from("comments").insert({
      id: c.id,
      session_id: c.sessionId,
      mark_id: c.markId,
      author_name: c.authorName,
      body: c.body,
      resolved: c.resolved,
      created_at: c.createdAt,
    });
    if (error) throw error;
  },

  async listComments(sessionId) {
    const { data, error } = await db().from("comments").select("*").eq("session_id", sessionId).order("created_at");
    if (error) throw error;
    return (data as DbComment[]).map(toComment);
  },

  async setCommentResolved(sessionId, commentId, resolved) {
    const { error } = await db().from("comments").update({ resolved }).eq("id", commentId).eq("session_id", sessionId);
    if (error) throw error;
  },
};
