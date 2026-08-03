import { requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { snapshot } from "@/lib/versions";

type Params = { params: Promise<{ id: string; versionId: string }> };

/** Author: fetch one version's full document (for preview). */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id, versionId } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const doc = await storage().getVersionDoc(id, versionId);
    if (!doc) return Response.json({ error: "version not found" }, { status: 404 });
    return Response.json({ doc });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Author: restore this version as the working doc (current doc is snapshotted first). */
export async function POST(req: Request, { params }: Params) {
  try {
    const { id, versionId } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    if (session.status !== "open") return Response.json({ error: "review closed" }, { status: 409 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const doc = await storage().getVersionDoc(id, versionId);
    if (!doc) return Response.json({ error: "version not found" }, { status: 404 });

    await snapshot(id, "Before restore", session.doc);
    await storage().updateSessionDoc(id, doc);
    return Response.json({ doc });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
