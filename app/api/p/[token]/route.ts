import { db } from "@/lib/db";

/**
 * Guest access, scoped entirely by the unguessable share token.
 * No auth cookie — possession of the link is the credential.
 */

type Params = { params: Promise<{ token: string }> };

async function sessionByToken(token: string) {
  const { data, error } = await db()
    .from("review_sessions")
    .select("id, draft_title, doc, status, updated_at")
    .eq("share_token", token)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function GET(_req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await sessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const { data: comments, error } = await db()
      .from("comments")
      .select("id, mark_id, author_name, body, resolved, created_at")
      .eq("session_id", session.id)
      .order("created_at");
    if (error) throw error;

    return Response.json({
      title: session.draft_title,
      doc: session.doc,
      status: session.status,
      updatedAt: session.updated_at,
      comments,
    });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

/** Guest autosave. Last write wins; suggestion marks make edits non-destructive anyway. */
export async function PATCH(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await sessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    if (session.status !== "open") return Response.json({ error: "review closed" }, { status: 409 });

    const { doc } = (await req.json()) as { doc?: unknown };
    if (!doc) return Response.json({ error: "doc required" }, { status: 400 });

    const { error } = await db()
      .from("review_sessions")
      .update({ doc, updated_at: new Date().toISOString() })
      .eq("id", session.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
