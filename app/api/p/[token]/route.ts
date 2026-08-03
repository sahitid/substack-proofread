import { docTooLarge } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { maybeSnapshotOnSave } from "@/lib/versions";

/**
 * Guest access, scoped entirely by the unguessable share token.
 * No auth cookie — possession of the link is the credential.
 */

type Params = { params: Promise<{ token: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await storage().getSessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const comments = await storage().listComments(session.id);
    return Response.json({
      title: session.draftTitle,
      doc: session.doc,
      status: session.status,
      updatedAt: session.updatedAt,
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
    const session = await storage().getSessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    if (session.status !== "open") return Response.json({ error: "review closed" }, { status: 409 });

    const { doc } = (await req.json()) as { doc?: unknown };
    if (!doc) return Response.json({ error: "doc required" }, { status: 400 });
    if (docTooLarge(doc)) return Response.json({ error: "document too large" }, { status: 413 });

    await storage().updateSessionDoc(session.id, doc as never);
    await maybeSnapshotOnSave(session.id, doc as never, "reviewer");
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
