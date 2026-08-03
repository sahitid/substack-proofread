import { requireOwner, authErrorResponse } from "@/lib/auth";
import { storage } from "@/lib/storage";

type Params = { params: Promise<{ id: string }> };

/** Owner: fetch a session with doc + comments for the review page. */
export async function GET(_req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const comments = await storage().listComments(id);
    return Response.json({ session, comments });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Owner: save the reviewed doc (after accept/reject edits). */
export async function PATCH(req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const { doc } = (await req.json()) as { doc?: unknown };
    if (!doc) return Response.json({ error: "doc required" }, { status: 400 });
    await storage().updateSessionDoc(id, doc as never);
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Owner: delete a session (rotating a leaked link = delete + recreate). */
export async function DELETE(_req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    await storage().deleteSession(id);
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
