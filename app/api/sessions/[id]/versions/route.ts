import { requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

/** Author: list version snapshots (metadata only, newest first). */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    return Response.json({ versions: await storage().listVersions(id) });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
