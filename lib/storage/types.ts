import type { PMNode } from "@/lib/editor/convert";

export type SettingsRow = {
  subdomain: string;
  cookieCiphertext: string | null;
};

export type SessionStatus = "open" | "pushed";

export type SessionRow = {
  id: string;
  substackDraftId: number;
  draftTitle: string | null;
  shareToken: string;
  doc: PMNode;
  originalDoc: PMNode;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
};

export type SessionSummary = Pick<
  SessionRow,
  "id" | "substackDraftId" | "shareToken" | "status" | "createdAt" | "updatedAt"
>;

export type CommentRow = {
  id: string;
  sessionId: string;
  markId: string;
  authorName: string;
  body: string;
  resolved: boolean;
  createdAt: string;
};

/**
 * Persistence contract. Two adapters exist:
 *  - redis.ts    (Upstash Redis — provision via Vercel Marketplace, recommended)
 *  - supabase.ts (Postgres — original backend, still supported)
 * Selection happens in index.ts based on which env vars are present.
 */
export interface ProofreadStorage {
  getSettings(): Promise<SettingsRow | null>;
  saveSettings(s: { subdomain: string; cookieCiphertext?: string }): Promise<void>;

  createSession(s: {
    id: string;
    substackDraftId: number;
    draftTitle: string | null;
    shareToken: string;
    doc: PMNode;
    originalDoc: PMNode;
  }): Promise<void>;
  getSession(id: string): Promise<SessionRow | null>;
  getSessionByToken(token: string): Promise<SessionRow | null>;
  listSessions(): Promise<SessionSummary[]>;
  updateSessionDoc(id: string, doc: PMNode): Promise<void>;
  markSessionPushed(id: string): Promise<void>;
  deleteSession(id: string): Promise<void>;

  addComment(c: CommentRow): Promise<void>;
  listComments(sessionId: string): Promise<CommentRow[]>;
  setCommentResolved(sessionId: string, commentId: string, resolved: boolean): Promise<void>;
}
