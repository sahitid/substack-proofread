import { readConnection, rateLimit } from "@/lib/api-helpers";
import { listDrafts } from "@/lib/substack/client";

/**
 * Proxy: list the author's Substack drafts using credentials supplied
 * in-flight from their browser. Nothing is stored server-side.
 */
export async function POST(req: Request) {
  try {
    const limited = await rateLimit(req, "drafts", 30, 300);
    if (limited) return limited;

    const conn = readConnection((await req.json()) as Record<string, unknown>);
    if (!conn) return Response.json({ error: "subdomain and connectSid required" }, { status: 400 });

    const drafts = await listDrafts(conn, 25);
    return Response.json({
      drafts: drafts.map((d) => ({
        id: d.id,
        draft_title: d.draft_title,
        draft_subtitle: d.draft_subtitle,
        draft_updated_at: d.draft_updated_at,
      })),
    });
  } catch (e) {
    const status = e instanceof Error && "status" in e ? Number((e as { status: number }).status) : 500;
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: status === 401 || status === 403 ? 401 : 502 });
  }
}
