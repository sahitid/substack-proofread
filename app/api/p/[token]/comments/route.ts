import { randomUUID } from "crypto";
import { storage } from "@/lib/storage";

type Params = { params: Promise<{ token: string }> };

export async function POST(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await storage().getSessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    if (session.status !== "open") return Response.json({ error: "review closed" }, { status: 409 });

    const { markId, author, body, parentId } = (await req.json()) as {
      markId?: string;
      author?: string;
      body?: string;
      parentId?: string;
    };
    if (!markId || !author?.trim() || !body?.trim()) {
      return Response.json({ error: "markId, author, body required" }, { status: 400 });
    }

    // Replies attach to an existing top-level comment (one level of nesting).
    if (parentId) {
      const parent = (await storage().listComments(session.id)).find((c) => c.id === parentId);
      if (!parent) return Response.json({ error: "parent comment not found" }, { status: 404 });
      if (parent.parentId) return Response.json({ error: "replies cannot be nested further" }, { status: 400 });
    }

    const comment = {
      id: randomUUID(),
      sessionId: session.id,
      markId,
      authorName: author.trim().slice(0, 60),
      body: body.trim().slice(0, 4000),
      resolved: false,
      createdAt: new Date().toISOString(),
      parentId: parentId ?? null,
    };
    await storage().addComment(comment);
    return Response.json({ comment });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await storage().getSessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const { commentId, resolved } = (await req.json()) as { commentId?: string; resolved?: boolean };
    if (!commentId || typeof resolved !== "boolean") {
      return Response.json({ error: "commentId and resolved required" }, { status: 400 });
    }

    await storage().setCommentResolved(session.id, commentId, resolved);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
