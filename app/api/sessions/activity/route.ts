import { tokensMatch } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";

/**
 * Batch activity for the author's dashboard: open comment counts and who
 * is in each editor right now. Each entry must present its owner token;
 * entries that fail auth are silently skipped rather than failing the batch.
 */
export async function POST(req: Request) {
  try {
    const { sessions } = (await req.json()) as { sessions?: { id?: string; ownerToken?: string }[] };
    if (!Array.isArray(sessions)) return Response.json({ error: "sessions required" }, { status: 400 });

    const results: Record<string, { openComments: number; othersHere: string[]; doneReviewers: string[] }> = {};
    await Promise.all(
      sessions.slice(0, 50).map(async ({ id, ownerToken }) => {
        if (!id || !ownerToken) return;
        const session = await storage().getSession(id);
        if (!session || !tokensMatch(ownerToken, session.ownerToken)) return;
        const [comments, editors, doneReviewers] = await Promise.all([
          storage().listComments(id),
          storage().listPresence(id),
          storage().listDone(id),
        ]);
        results[id] = {
          openComments: comments.filter((c) => !c.resolved).length,
          othersHere: editors.filter((e) => e.name !== "Author").map((e) => e.name),
          doneReviewers,
        };
      }),
    );

    return Response.json({ activity: results });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
