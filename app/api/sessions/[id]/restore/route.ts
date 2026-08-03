import { requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { updateDraftBody, type SubstackConfig } from "@/lib/substack/client";

type Params = { params: Promise<{ id: string }> };

/** Safety hatch: write the pristine pre-review body back to the Substack draft. */
export async function POST(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const body = (await req.json().catch(() => ({}))) as { connectSid?: string };
    const connectSid = body.connectSid?.trim();
    if (!connectSid) return Response.json({ error: "connectSid required" }, { status: 400 });

    const cfg: SubstackConfig = { subdomain: session.subdomain, connectSid };
    await updateDraftBody(cfg, session.substackDraftId, session.originalDoc);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
