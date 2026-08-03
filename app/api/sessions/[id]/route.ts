import { docTooLarge, requireOwner } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { maybeSnapshotOnSave } from "@/lib/versions";

type Params = { params: Promise<{ id: string }> };

/** Author: fetch a session with doc + comments for the review page. */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const comments = await storage().listComments(id);
    const { ownerToken: _omit, ...safe } = session;
    return Response.json({ session: safe, comments });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Author: save the reviewed doc (after accept/reject edits). */
export async function PATCH(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const { doc, editMode } = (await req.json()) as { doc?: unknown; editMode?: string };

    if (editMode !== undefined) {
      if (editMode !== "open" && editMode !== "single") {
        return Response.json({ error: "editMode must be 'open' or 'single'" }, { status: 400 });
      }
      await storage().setEditMode(id, editMode);
      if (!doc) return Response.json({ ok: true });
    }

    if (!doc) return Response.json({ error: "doc required" }, { status: 400 });
    if (docTooLarge(doc)) return Response.json({ error: "document too large" }, { status: 413 });
    await storage().updateSessionDoc(id, doc as never);
    await maybeSnapshotOnSave(id, doc as never, "author");
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Author: delete a session (kills the share link and all stored content). */
export async function DELETE(req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ ok: true });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    await storage().deleteSession(id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
