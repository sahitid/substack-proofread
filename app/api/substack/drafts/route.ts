import { readConnection, rateLimit } from "@/lib/api-helpers";
import { listDrafts } from "@/lib/substack/client";

/**
 * Proxy: list the author's Substack drafts using credentials supplied
 * in-flight from their browser. Nothing is stored server-side.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;

    // Local development fixture: lets the workspace render without Substack
    // credentials or Redis. Never active in production.
    if (process.env.NODE_ENV !== "production" && body.connectSid === "demo") {
      const mk = (id: number, t: string, sub: string | null, days: number, pub = false) => ({
        id, draft_title: t, draft_subtitle: sub,
        draft_updated_at: new Date(Date.now() - days * 864e5).toISOString(),
        is_published: pub, post_date: pub ? new Date(Date.now() - days * 864e5).toISOString() : null,
        type: null, audience: null, email_sent_at: null,
        comment_count: pub ? 4 : null, reaction_count: pub ? 23 : null,
      });
      return Response.json({
        drafts: [
          mk(1, "who am i?", null, 1),
          mk(2, "thought frameworks [reviewed]", "a working taxonomy", 13),
          mk(3, "i am a mosaic of everyone i've ever loved, even for a heartbeat", null, 18),
          mk(4, "letter to 4/8/26 from 4/7/26", null, 70),
          mk(5, "leapster games", "on growing up handheld", 5),
          mk(6, "finding myself", null, 1),
          mk(7, "the failure report", null, 40, true),
        ],
      });
    }

    const limited = await rateLimit(req, "drafts", 30, 300);
    if (limited) return limited;

    const conn = readConnection(body);
    if (!conn) return Response.json({ error: "subdomain and connectSid required" }, { status: 400 });

    const drafts = await listDrafts(conn, 50);
    return Response.json({
      drafts: drafts.map((d) => ({
        id: d.id,
        draft_title: d.draft_title,
        draft_subtitle: d.draft_subtitle,
        draft_updated_at: d.draft_updated_at,
        is_published: Boolean(d.is_published),
        post_date: d.post_date ?? null,
        type: d.type ?? null,
        audience: d.audience ?? null,
        email_sent_at: d.email_sent_at ?? null,
        comment_count: typeof d.comment_count === "number" ? d.comment_count : null,
        reaction_count: d.reactions ? Object.values(d.reactions).reduce((a, b) => a + b, 0) : null,
      })),
    });
  } catch (e) {
    const status = e instanceof Error && "status" in e ? Number((e as { status: number }).status) : 500;
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: status === 401 || status === 403 ? 401 : 502 });
  }
}
