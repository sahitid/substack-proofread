import { requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { snapshot } from "@/lib/versions";
import { toEditorDoc, type PMNode } from "@/lib/editor/convert";
import type { SessionRow } from "@/lib/storage";

type Params = { params: Promise<{ id: string; versionId: string }> };

/**
 * "original" is the synthetic version the list endpoint always offers: the
 * pristine Substack pull kept on the session itself.
 */
async function docForVersion(session: SessionRow, versionId: string): Promise<PMNode | null> {
  if (versionId === "original") return toEditorDoc(session.originalDoc);
  return storage().getVersionDoc(session.id, versionId);
}

/** Author: fetch one version's full document (for preview). */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id, versionId } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const doc = await docForVersion(session, versionId);
    if (!doc) return Response.json({ error: "version not found" }, { status: 404 });
    return Response.json({ doc });
  } catch (e) {
    console.error("get version failed", e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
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

    const doc = await docForVersion(session, versionId);
    if (!doc) return Response.json({ error: "version not found" }, { status: 404 });

    await snapshot(id, "Before restore", session.doc);
    await storage().updateSessionDoc(id, doc);
    return Response.json({ doc });
  } catch (e) {
    console.error("restore version failed", e);
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
