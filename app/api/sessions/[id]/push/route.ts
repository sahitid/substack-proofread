import { requireOwner, authErrorResponse } from "@/lib/auth";
import { db, getSubstackConfig } from "@/lib/db";
import { updateDraftBody, uploadImage } from "@/lib/substack/client";
import { fromEditorDoc, hasUnresolvedSuggestions, type PMNode } from "@/lib/editor/convert";

type Params = { params: Promise<{ id: string }> };

const SUBSTACK_IMAGE_HOSTS = ["substack-post-media.s3.amazonaws.com", "substackcdn.com"];

/** Accept-all fallback for force pushes: drop deletion-marked text, keep insertions. */
function acceptAll(node: PMNode): PMNode | null {
  if (node.type === "text" && node.marks?.some((m) => m.type === "deletion")) return null;
  const out: PMNode = { ...node };
  if (out.marks) {
    out.marks = out.marks.filter((m) => m.type !== "insertion" && m.type !== "deletion");
    if (out.marks.length === 0) delete out.marks;
  }
  if (out.content) {
    out.content = out.content.map(acceptAll).filter((n): n is PMNode => n !== null);
  }
  return out;
}

function isSubstackHosted(src: string): boolean {
  try {
    const host = new URL(src).hostname;
    return SUBSTACK_IMAGE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Substack silently strips foreign image URLs — re-host them first. */
async function rehostForeignImages(node: PMNode, cfg: NonNullable<Awaited<ReturnType<typeof getSubstackConfig>>>): Promise<void> {
  if (node.type === "image2" && node.attrs?.src && typeof node.attrs.src === "string" && !isSubstackHosted(node.attrs.src)) {
    const res = await fetch(node.attrs.src);
    if (!res.ok) throw new Error(`could not fetch image for re-hosting: ${node.attrs.src}`);
    const contentType = res.headers.get("content-type") ?? "image/png";
    const buf = Buffer.from(await res.arrayBuffer());
    const uploaded = await uploadImage(cfg, `data:${contentType};base64,${buf.toString("base64")}`);
    node.attrs.src = uploaded.url;
  }
  for (const child of node.content ?? []) await rehostForeignImages(child, cfg);
}

export async function POST(req: Request, { params }: Params) {
  try {
    await requireOwner();
    const { id } = await params;
    const { force } = (await req.json().catch(() => ({}))) as { force?: boolean };

    const { data: session, error } = await db().from("review_sessions").select("*").eq("id", id).single();
    if (error) throw error;

    let editorDoc = session.doc as PMNode;
    if (hasUnresolvedSuggestions(editorDoc)) {
      if (!force) {
        return Response.json(
          { error: "unresolved suggestions remain — accept/reject them, or push with force to accept all" },
          { status: 409 },
        );
      }
      editorDoc = acceptAll(editorDoc)!;
    }

    const substackDoc = fromEditorDoc(editorDoc, session.original_doc as PMNode);

    const cfg = await getSubstackConfig();
    if (!cfg) return Response.json({ error: "not configured" }, { status: 409 });

    await rehostForeignImages(substackDoc, cfg);
    await updateDraftBody(cfg, session.substack_draft_id, substackDoc);

    await db()
      .from("review_sessions")
      .update({ status: "pushed", pushed_at: new Date().toISOString() })
      .eq("id", id);

    return Response.json({ ok: true });
  } catch (e) {
    return authErrorResponse(e) ?? Response.json({ error: String(e) }, { status: 500 });
  }
}
