import { db } from "@/lib/db";

type Params = { params: Promise<{ token: string }> };

async function sessionIdByToken(token: string): Promise<{ id: string; status: string } | null> {
  const { data, error } = await db()
    .from("review_sessions")
    .select("id, status")
    .eq("share_token", token)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function POST(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await sessionIdByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    if (session.status !== "open") return Response.json({ error: "review closed" }, { status: 409 });

    const { markId, author, body } = (await req.json()) as { markId?: string; author?: string; body?: string };
    if (!markId || !author?.trim() || !body?.trim()) {
      return Response.json({ error: "markId, author, body required" }, { status: 400 });
    }

    const { data, error } = await db()
      .from("comments")
      .insert({ session_id: session.id, mark_id: markId, author_name: author.trim().slice(0, 60), body: body.trim().slice(0, 4000) })
      .select("*")
      .single();
    if (error) throw error;
    return Response.json({ comment: data });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await sessionIdByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const { commentId, resolved } = (await req.json()) as { commentId?: string; resolved?: boolean };
    if (!commentId || typeof resolved !== "boolean") {
      return Response.json({ error: "commentId and resolved required" }, { status: 400 });
    }

    const { error } = await db()
      .from("comments")
      .update({ resolved })
      .eq("id", commentId)
      .eq("session_id", session.id);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
