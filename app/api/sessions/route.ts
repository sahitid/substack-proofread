import { randomBytes } from "crypto";
import { requireOwner, authErrorResponse } from "@/lib/auth";
import { db, getSubstackConfig } from "@/lib/db";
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
    const editorDoc = toEditorDoc(substackDoc);
    const shareToken = randomBytes(24).toString("base64url");

    const { data, error } = await db()
      .from("review_sessions")
      .insert({
        substack_draft_id: draftId,
        draft_title: draft.draft_title,
        share_token: shareToken,
        doc: editorDoc,
        original_doc: substackDoc,
      })
      .select("id, share_token")
      .single();
    if (error) throw error;

    return Response.json({ id: data.id, shareToken: data.share_token });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
