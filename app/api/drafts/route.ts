import { requireOwner, authErrorResponse } from "@/lib/auth";
import { storage, getSubstackConfig } from "@/lib/storage";
import { listDrafts } from "@/lib/substack/client";

/** Live Substack drafts merged with any open review sessions. */
export async function GET() {
  try {
    await requireOwner();
    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    const [drafts, sessions] = await Promise.all([listDrafts(cfg, 25), storage().listSessions()]);
    return Response.json({ drafts, sessions });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
