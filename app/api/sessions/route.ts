import { randomBytes, randomUUID } from "crypto";
import { docTooLarge, readConnection, rateLimit } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { getDraft, parseDraftBody } from "@/lib/substack/client";
import { toEditorDoc } from "@/lib/editor/convert";
import { snapshot } from "@/lib/versions";

/**
 * Create a review session: pulls the draft with the author's in-flight
 * credentials, stores ONLY the document, and returns two secrets —
 * the guest share token and the author's owner token.
 */
export async function POST(req: Request) {
  try {
    const limited = await rateLimit(req, "create", 10, 3600);
    if (limited) return limited;

    const body = (await req.json()) as Record<string, unknown>;
    const conn = readConnection(body);
    const draftId = Number(body.draftId);
    if (!conn || !draftId) return Response.json({ error: "subdomain, connectSid, draftId required" }, { status: 400 });

    // Fetching the draft with the caller's own cookie proves they are the
    // author before anything below trusts them with session secrets.
    const draft = await getDraft(conn, draftId);

    // One live session per draft: creating a second link would fork the
    // review. Instead of a dead-end error, hand the proven author the
    // existing session so this browser re-adopts it (covers sessions made
    // in another browser or lost from localStorage).
    const existing = await storage().findSessionByDraft(conn.subdomain, draftId);
    if (existing) {
      return Response.json({
        id: existing.id,
        shareToken: existing.shareToken,
        ownerToken: existing.ownerToken,
        title: existing.draftTitle,
        existing: true,
      });
    }

    if (draft.is_published) {
      return Response.json(
        { error: "this post is already published. Proofreading only works on unpublished drafts." },
        { status: 409 },
      );
    }
    const substackDoc = parseDraftBody(draft);
    if (docTooLarge(substackDoc)) {
      return Response.json({ error: "draft is too large for proofreading (900KB limit)" }, { status: 413 });
    }

    const id = randomUUID();
    const shareToken = randomBytes(24).toString("base64url");
    const ownerToken = randomBytes(24).toString("base64url");

    const editorDoc = toEditorDoc(substackDoc);
    await storage().createSession({
      id,
      subdomain: conn.subdomain,
      substackDraftId: draftId,
      draftTitle: draft.draft_title,
      shareToken,
      ownerToken,
      doc: editorDoc,
      originalDoc: substackDoc,
    });
    await snapshot(id, "Original from Substack", editorDoc);

    return Response.json({ id, shareToken, ownerToken, title: draft.draft_title });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
