import { randomBytes, randomUUID } from "crypto";
import { docTooLarge, readConnection, rateLimit } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { getDraft, parseDraftBody } from "@/lib/substack/client";
import { toEditorDoc } from "@/lib/editor/convert";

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

    const draft = await getDraft(conn, draftId);
    const substackDoc = parseDraftBody(draft);
    if (docTooLarge(substackDoc)) {
      return Response.json({ error: "draft is too large for proofreading (900KB limit)" }, { status: 413 });
    }

    const id = randomUUID();
    const shareToken = randomBytes(24).toString("base64url");
    const ownerToken = randomBytes(24).toString("base64url");

    await storage().createSession({
      id,
      subdomain: conn.subdomain,
      substackDraftId: draftId,
      draftTitle: draft.draft_title,
      shareToken,
      ownerToken,
      doc: toEditorDoc(substackDoc),
      originalDoc: substackDoc,
    });

    return Response.json({ id, shareToken, ownerToken, title: draft.draft_title });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
