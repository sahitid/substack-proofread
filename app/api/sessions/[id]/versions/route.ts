import { requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

/**
 * Author: list version snapshots (metadata only, newest first).
 *
 * Every session keeps `originalDoc`, so the pristine pull is always
 * restorable even when its snapshot was never written (sessions created
 * before history shipped, or a snapshot write that failed). Synthesize
 * that entry rather than showing an empty history.
 */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const versions = await storage().listVersions(id);
    if (!versions.some((v) => v.label === "Original from Substack")) {
      versions.push({ id: "original", label: "Original from Substack", createdAt: session.createdAt });
    }

    return Response.json({ versions });
  } catch (e) {
    console.error("list versions failed", e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
