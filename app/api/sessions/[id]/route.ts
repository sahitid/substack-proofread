import { requireOwner, authErrorResponse } from "@/lib/auth";
import { db } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

/** Owner: fetch a session with doc + comments for the review page. */
export async function GET(_req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const [sessionRes, commentsRes] = await Promise.all([
      db().from("review_sessions").select("*").eq("id", id).single(),
      db().from("comments").select("*").eq("session_id", id).order("created_at"),
    ]);
    if (sessionRes.error) throw sessionRes.error;
    if (commentsRes.error) throw commentsRes.error;
    return Response.json({ session: sessionRes.data, comments: commentsRes.data });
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
    const { error } = await db()
      .from("review_sessions")
      .update({ doc, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw error;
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
    const { error } = await db().from("review_sessions").delete().eq("id", id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
