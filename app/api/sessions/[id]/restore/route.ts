import { requireOwner, authErrorResponse } from "@/lib/auth";
import { storage, getSubstackConfig } from "@/lib/storage";
import { updateDraftBody } from "@/lib/substack/client";

type Params = { params: Promise<{ id: string }> };

/** Safety hatch: write the pristine pre-review body back to the Substack draft. */
export async function POST(_req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    await updateDraftBody(cfg, session.substackDraftId, session.originalDoc);
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
