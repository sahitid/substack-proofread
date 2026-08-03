import { randomBytes, randomUUID } from "crypto";
import { requireOwner, authErrorResponse } from "@/lib/auth";
import { storage, getSubstackConfig } from "@/lib/storage";
import { getDraft, parseDraftBody } from "@/lib/substack/client";
import { toEditorDoc } from "@/lib/editor/convert";

/** Create a review session for a Substack draft -> returns the share link token. */
export async function POST(req: Request) {
  try {
    await requireOwner();
    const { draftId } = (await req.json()) as { draftId?: number };
    if (!draftId) return Response.json({ error: "draftId required" }, { status: 400 });

    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    const draft = await getDraft(cfg, draftId);
    const substackDoc = parseDraftBody(draft);
    const id = randomUUID();
    const shareToken = randomBytes(24).toString("base64url");

    await storage().createSession({
      id,
      substackDraftId: draftId,
      draftTitle: draft.draft_title,
      shareToken,
      doc: toEditorDoc(substackDoc),
      originalDoc: substackDoc,
    });

    return Response.json({ id, shareToken });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
