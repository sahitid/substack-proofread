import { requireOwner, authErrorResponse } from "@/lib/auth";
import { db, getSubstackConfig } from "@/lib/db";
import { listDrafts } from "@/lib/substack/client";

/** Live Substack drafts merged with any open review sessions. */
export async function GET() {
  try {
    await requireOwner();
    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    const [drafts, sessionsRes] = await Promise.all([
      listDrafts(cfg, 25),
      db().from("review_sessions").select("id, substack_draft_id, share_token, status, updated_at, created_at"),
    ]);
    if (sessionsRes.error) throw sessionsRes.error;

    return Response.json({ drafts, sessions: sessionsRes.data });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
