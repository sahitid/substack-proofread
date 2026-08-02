import { requireOwner, authErrorResponse } from "@/lib/auth";
import { db, getSubstackConfig } from "@/lib/db";
import { updateDraftBody } from "@/lib/substack/client";
import type { PMNode } from "@/lib/editor/convert";

type Params = { params: Promise<{ id: string }> };

/** Safety hatch: write the pristine pre-review body back to the Substack draft. */
export async function POST(_req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const { data: session, error } = await db()
      .from("review_sessions")
      .select("substack_draft_id, original_doc")
      .eq("id", id)
      .single();
    if (error) throw error;

    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    await updateDraftBody(cfg, session.substack_draft_id, session.original_doc as PMNode);
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
