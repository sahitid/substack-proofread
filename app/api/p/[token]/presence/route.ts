import { storage } from "@/lib/storage";

type Params = { params: Promise<{ token: string }> };

/**
 * Heartbeat: marks the caller as present and returns who else is in the
 * editor, the session's edit mode, and the doc's last-updated stamp so
 * clients can pull fresh content when idle.
 */
export async function POST(req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const session = await storage().getSessionByToken(token);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });

    const { name } = (await req.json().catch(() => ({}))) as { name?: string };
    const clean = name?.trim().slice(0, 60);
    if (clean) await storage().touchPresence(session.id, clean);

    const editors = await storage().listPresence(session.id);
    return Response.json({
      editors,
      editMode: session.editMode ?? "open",
      updatedAt: session.updatedAt,
      status: session.status,
    });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
