import { requireOwner, rateLimit } from "@/lib/api-helpers";
import { storage } from "@/lib/storage";
import { updateDraftBody, uploadImage, type SubstackConfig } from "@/lib/substack/client";
import { fromEditorDoc, hasUnresolvedSuggestions, type PMNode } from "@/lib/editor/convert";
import { snapshot } from "@/lib/versions";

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
async function rehostForeignImages(node: PMNode, cfg: SubstackConfig): Promise<void> {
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

/**
 * Push the reviewed doc back into the ORIGINAL Substack draft. The author's
 * cookie arrives in-flight from their browser; the target publication +
 * draft id were pinned at session creation and cannot be redirected.
 */
export async function POST(req: Request, { params }: Params) {
  try {
    const limited = await rateLimit(req, "push", 20, 3600);
    if (limited) return limited;

    const { id } = await params;
    const session = await storage().getSession(id);
    if (!session) return Response.json({ error: "not found" }, { status: 404 });
    const denied = requireOwner(req, session);
    if (denied) return denied;

    const body = (await req.json().catch(() => ({}))) as { connectSid?: string; force?: boolean };
    const connectSid = body.connectSid?.trim();
    if (!connectSid) return Response.json({ error: "connectSid required" }, { status: 400 });

    let editorDoc = session.doc;
    if (hasUnresolvedSuggestions(editorDoc)) {
      if (!body.force) {
        return Response.json(
          { error: "unresolved suggestions remain. Accept or reject them, or push again with force to accept all." },
          { status: 409 },
        );
      }
      editorDoc = acceptAll(editorDoc)!;
    }

    const substackDoc = fromEditorDoc(editorDoc, session.originalDoc);
    const cfg: SubstackConfig = { subdomain: session.subdomain, connectSid };

    await snapshot(id, "Pushed to Substack", editorDoc);
    await rehostForeignImages(substackDoc, cfg);
    await updateDraftBody(cfg, session.substackDraftId, substackDoc);
    await storage().markSessionPushed(id);

    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
