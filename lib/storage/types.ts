import type { PMNode } from "@/lib/editor/convert";

export type SessionStatus = "open" | "pushed";

export type SessionRow = {
  id: string;
  /** Publication subdomain pinned at creation — pushes only ever target this draft. */
  subdomain: string;
  substackDraftId: number;
  draftTitle: string | null;
  /** Guest link credential. */
  shareToken: string;
  /** Author credential — returned once at creation, kept in the author's browser. */
  ownerToken: string;
  doc: PMNode;
  originalDoc: PMNode;
  status: SessionStatus;
  /** "open" = everyone edits at once; "single" = one active editor, others watch. */
  editMode?: "open" | "single";
  createdAt: string;
  updatedAt: string;
  pushedAt: string | null;
};

export type PresenceRow = {
  name: string;
  firstSeen: string;
  lastActive: string;
};

export type CommentRow = {
  id: string;
  sessionId: string;
  markId: string;
  authorName: string;
  body: string;
  resolved: boolean;
  createdAt: string;
  /** Set on replies; top-level comments have no parent. */
  parentId?: string | null;
};

export type VersionMeta = {
  id: string;
  label: string;
  createdAt: string;
};

/**
 * Persistence contract. The server stores documents and comments only —
 * never Substack credentials. Backed by Upstash Redis (redis.ts).
 */
export interface ProofreadStorage {
  createSession(s: Omit<SessionRow, "status" | "createdAt" | "updatedAt" | "pushedAt">): Promise<void>;
  getSession(id: string): Promise<SessionRow | null>;
  getSessionByToken(token: string): Promise<SessionRow | null>;
  /** The one live session for a draft, if any (one session per draft). */
  findSessionByDraft(subdomain: string, draftId: number): Promise<SessionRow | null>;
  updateSessionDoc(id: string, doc: PMNode): Promise<void>;
  setEditMode(id: string, mode: "open" | "single"): Promise<void>;
  markSessionPushed(id: string): Promise<void>;
  deleteSession(id: string): Promise<void>;

  /** Presence heartbeats (who is in the editor right now). */
  touchPresence(sessionId: string, name: string): Promise<void>;
  listPresence(sessionId: string): Promise<PresenceRow[]>;

  /** "I'm done reviewing" signals from guests. */
  markDone(sessionId: string, name: string): Promise<void>;
  listDone(sessionId: string): Promise<string[]>;

  addComment(c: CommentRow): Promise<void>;
  listComments(sessionId: string): Promise<CommentRow[]>;
  setCommentResolved(sessionId: string, commentId: string, resolved: boolean): Promise<void>;

  /** Version snapshots, newest first. Docs are stored separately from metadata. */
  addVersion(sessionId: string, label: string, doc: PMNode): Promise<void>;
  listVersions(sessionId: string): Promise<VersionMeta[]>;
  getVersionDoc(sessionId: string, versionId: string): Promise<PMNode | null>;

  /** Sliding-window counter for rate limiting. Returns the count within the window. */
  bumpCounter(key: string, windowSeconds: number): Promise<number>;
}
