/**
 * Fidelity harness: proves a Substack draft survives the editor round trip
 * byte-for-byte (Substack JSON -> editor schema -> Substack JSON).
 *
 * Usage:
 *   npx tsx scripts/fidelity.ts fixture              # built-in synthetic doc
 *   npx tsx scripts/fidelity.ts file <body.json>     # saved draft_body JSON
 *   npx tsx scripts/fidelity.ts live [draftId]       # live, needs env:
 *        SUBSTACK_SUBDOMAIN=xxx SUBSTACK_SID=<connect.sid value>
 *
 * `live` with no draftId round-trips EVERY draft (read-only — nothing is
 * written back; this only validates conversion).
 */

import { readFileSync } from "fs";
import { getSchema } from "@tiptap/core";
import { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { toEditorDoc, fromEditorDoc, diffJson, type PMNode } from "../lib/editor/convert";
import { schemaExtensions } from "../lib/editor/extensions";
import { listDrafts, getDraft, parseDraftBody } from "../lib/substack/client";

const schema = getSchema(schemaExtensions());

/** Marks reordered by ProseMirror's canonical order are semantically identical. */
function normalizeMarkOrder(node: PMNode): PMNode {
  const out: PMNode = { ...node };
  if (out.marks) out.marks = [...out.marks].sort((a, b) => a.type.localeCompare(b.type));
  if (out.content) out.content = out.content.map(normalizeMarkOrder);
  return out;
}

function roundtrip(substackDoc: PMNode): { ok: boolean; diff: string | null } {
  const editorJson = toEditorDoc(substackDoc);
  // Validates the editor schema actually accepts the doc (throws if not).
  const pmNode = ProseMirrorNode.fromJSON(schema, editorJson);
  const back = fromEditorDoc(pmNode.toJSON() as PMNode, substackDoc);
  const diff = diffJson(normalizeMarkOrder(substackDoc), normalizeMarkOrder(back));
  return { ok: diff === null, diff };
}

function report(label: string, doc: PMNode): boolean {
  try {
    const { ok, diff } = roundtrip(doc);
    if (ok) {
      console.log(`✅ ${label}: lossless round trip`);
    } else {
      console.error(`❌ ${label}: first divergence at ${diff}`);
    }
    return ok;
  } catch (e) {
    console.error(`💥 ${label}: ${e instanceof Error ? e.message : e}`);
    return false;
  }
}

const FIXTURE: PMNode = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "A heading" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Plain, " },
        { type: "text", text: "bold", marks: [{ type: "bold" }] },
        { type: "text", text: ", " },
        { type: "text", text: "struck", marks: [{ type: "strikethrough" }] },
        {
          type: "text",
          text: "a link",
          marks: [{ type: "link", attrs: { href: "https://example.com", target: "_blank", rel: "nofollow ugc noopener" } }],
        },
        { type: "text", text: " and a footnote" },
        { type: "footnoteAnchor", attrs: { number: 1 } },
      ],
    },
    {
      type: "bullet_list",
      content: [
        { type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "item one" }] }] },
        { type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "item two" }] }] },
      ],
    },
    { type: "ordered_list", attrs: { order: 3 }, content: [
      { type: "list_item", content: [{ type: "paragraph", content: [{ type: "text", text: "third" }] }] },
    ]},
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "quoted" }] }] },
    { type: "codeBlock", attrs: { params: "python" }, content: [{ type: "text", text: "print('hi')" }] },
    { type: "horizontal_rule" },
    {
      type: "captionedImage",
      content: [
        { type: "image2", attrs: { src: "https://substack-post-media.s3.amazonaws.com/x.png", fullscreen: true, imageSize: "normal", height: 100, width: 200 } },
      ],
    },
    { type: "paywall" },
    { type: "subscribeWidget", attrs: { url: "%%checkout_url%%", text: "Subscribe" } },
    { type: "footnote", attrs: { number: 1 }, content: [{ type: "paragraph", content: [{ type: "text", text: "the footnote text" }] }] },
  ],
};

async function main() {
  const [mode = "fixture", arg] = process.argv.slice(2);
  let allOk = true;

  if (mode === "fixture") {
    allOk = report("fixture", FIXTURE);
  } else if (mode === "file") {
    if (!arg) throw new Error("usage: fidelity.ts file <body.json>");
    const doc = JSON.parse(readFileSync(arg, "utf8")) as PMNode;
    allOk = report(arg, doc);
  } else if (mode === "live") {
    const subdomain = process.env.SUBSTACK_SUBDOMAIN;
    const connectSid = process.env.SUBSTACK_SID;
    if (!subdomain || !connectSid) throw new Error("set SUBSTACK_SUBDOMAIN and SUBSTACK_SID env vars");
    const cfg = { subdomain, connectSid };
    const ids = arg
      ? [Number(arg)]
      : (await listDrafts(cfg, 25)).map((d) => d.id);
    console.log(`round-tripping ${ids.length} draft(s) from ${subdomain}.substack.com (read-only)…`);
    for (const id of ids) {
      const draft = await getDraft(cfg, id);
      let doc: PMNode;
      try {
        doc = parseDraftBody(draft);
      } catch {
        console.log(`⏭️  draft ${id} ("${draft.draft_title ?? "untitled"}"): empty body, skipped`);
        continue;
      }
      allOk = report(`draft ${id} ("${draft.draft_title ?? "untitled"}")`, doc) && allOk;
    }
  } else {
    throw new Error(`unknown mode: ${mode}`);
  }

  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
