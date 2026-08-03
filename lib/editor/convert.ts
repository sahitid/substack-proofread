/**
 * Lossless translation between Substack's ProseMirror JSON and the
 * editor-side document our TipTap schema understands.
 *
 * Substack node/mark names (reverse-engineered):
 *   marks: bold, italic, strikethrough, code, link
 *   nodes: paragraph, heading, codeBlock, blockquote, bullet_list,
 *          ordered_list, list_item, horizontal_rule, captionedImage > image2,
 *          footnote, footnoteAnchor, paywall, text, hard_break(?)
 *
 * Anything we don't recognize is wrapped verbatim into an `unknownBlock`
 * (or `rawMark` for marks) so it survives the round trip untouched.
 */

export type PMNode = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PMNode[];
  marks?: PMMark[];
  text?: string;
};

export type PMMark = { type: string; attrs?: Record<string, unknown> };

// Substack name -> editor (TipTap) name. Identity mappings omitted.
const NODE_NAME_TO_EDITOR: Record<string, string> = {
  bullet_list: "bulletList",
  ordered_list: "orderedList",
  list_item: "listItem",
  horizontal_rule: "horizontalRule",
  hard_break: "hardBreak",
};
const NODE_NAME_FROM_EDITOR: Record<string, string> = Object.fromEntries(
  Object.entries(NODE_NAME_TO_EDITOR).map(([k, v]) => [v, k]),
);

const MARK_NAME_TO_EDITOR: Record<string, string> = {
  strikethrough: "strike",
};
const MARK_NAME_FROM_EDITOR: Record<string, string> = Object.fromEntries(
  Object.entries(MARK_NAME_TO_EDITOR).map(([k, v]) => [v, k]),
);

// Node types the editor schema declares (after name translation).
const KNOWN_EDITOR_NODES = new Set([
  "doc",
  "paragraph",
  "text",
  "heading",
  "blockquote",
  "codeBlock",
  "bulletList",
  "orderedList",
  "listItem",
  "horizontalRule",
  "hardBreak",
  "captionedImage",
  "image2",
  "footnote",
  "footnoteAnchor",
  "paywall",
]);

const KNOWN_EDITOR_MARKS = new Set(["bold", "italic", "strike", "code", "link"]);

// Editor-only marks that must never reach Substack.
const EDITOR_ONLY_MARKS = new Set(["insertion", "deletion", "comment"]);

// Nodes whose original attrs we stash wholesale under `raw` because the
// editor treats them as opaque or semi-opaque.
const RAW_ATTR_NODES = new Set(["image2", "captionedImage", "footnote", "footnoteAnchor", "paywall"]);

/** Per-type attr translation Substack -> editor. */
function attrsToEditor(type: string, attrs: Record<string, unknown> | undefined) {
  if (attrs === undefined) return undefined;
  if (type === "codeBlock") {
    // Substack: { params: "js" } — TipTap: { language: "js" }
    const { params, ...rest } = attrs;
    return { ...rest, language: params ?? null };
  }
  if (type === "orderedList") {
    const { order, ...rest } = attrs;
    return { ...rest, start: order ?? 1 };
  }
  return attrs;
}

/** Per-type attr translation editor -> Substack. */
function attrsFromEditor(type: string, attrs: Record<string, unknown> | undefined) {
  if (attrs === undefined) return undefined;
  const clean: Record<string, unknown> = { ...attrs };
  if (type === "codeBlock") {
    const { language, ...rest } = clean;
    return language == null ? rest : { ...rest, params: language };
  }
  if (type === "orderedList") {
    const { start, ...rest } = clean;
    return { ...rest, order: start ?? 1 };
  }
  return clean;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  for (const k of Object.keys(obj)) if (obj[k] === undefined) delete obj[k];
  return obj;
}

function markToEditor(mark: PMMark): PMMark {
  const name = MARK_NAME_TO_EDITOR[mark.type] ?? mark.type;
  if (KNOWN_EDITOR_MARKS.has(name)) {
    return stripUndefined({ type: name, attrs: mark.attrs });
  }
  // Unknown mark: preserve verbatim inside a rawMark.
  return { type: "rawMark", attrs: { original: mark } };
}

function markFromEditor(mark: PMMark): PMMark | null {
  if (EDITOR_ONLY_MARKS.has(mark.type)) return null;
  if (mark.type === "rawMark") return (mark.attrs?.original as PMMark) ?? null;
  const name = MARK_NAME_FROM_EDITOR[mark.type] ?? mark.type;
  const attrs = mark.attrs && Object.keys(mark.attrs).length > 0 ? pruneNullAttrs(mark.attrs) : undefined;
  return stripUndefined({ type: name, attrs });
}

/** TipTap fills declared-but-absent attrs with null; drop them on the way out. */
function pruneNullAttrs(attrs: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) out[k] = v;
  return Object.keys(out).length > 0 ? out : undefined;
}

// Editor nodes whose direct children are inline content.
const TEXTBLOCK_NODES = new Set(["paragraph", "heading", "codeBlock"]);

/** Substack JSON -> editor JSON. */
export function toEditorDoc(node: PMNode): PMNode {
  return nodeToEditor(node, false);
}

function nodeToEditor(node: PMNode, inline: boolean): PMNode {
  if (node.type === "text") {
    return stripUndefined({
      type: "text",
      text: node.text,
      marks: node.marks?.map(markToEditor),
    });
  }

  const name = NODE_NAME_TO_EDITOR[node.type] ?? node.type;

  if (!KNOWN_EDITOR_NODES.has(name)) {
    // Opaque passthrough — rendered as a locked chip, re-emitted verbatim.
    return { type: inline ? "unknownInline" : "unknownBlock", attrs: { original: node } };
  }

  const childrenInline = TEXTBLOCK_NODES.has(name);

  if (RAW_ATTR_NODES.has(name)) {
    return stripUndefined({
      type: name,
      attrs: { raw: node.attrs ?? {} },
      content: node.content?.map((c) => nodeToEditor(c, childrenInline)),
    });
  }

  return stripUndefined({
    type: name,
    attrs: attrsToEditor(name, node.attrs),
    content: node.content?.map((c) => nodeToEditor(c, childrenInline)),
  });
}

/**
 * Editor JSON -> Substack JSON.
 *
 * `originalDoc` supplies doc-level attrs so we re-emit them untouched.
 * Throws if unresolved suggestion marks remain — accept/reject first
 * (deletion-marked text must not silently reach Substack).
 */
export function fromEditorDoc(editorDoc: PMNode, originalDoc?: PMNode): PMNode {
  const out = nodeFromEditor(editorDoc);
  if (!out) throw new Error("document root vanished during conversion");
  if (originalDoc?.attrs) out.attrs = originalDoc.attrs;
  return out;
}

export function hasUnresolvedSuggestions(node: PMNode): boolean {
  if (node.marks?.some((m) => m.type === "insertion" || m.type === "deletion")) return true;
  return node.content?.some(hasUnresolvedSuggestions) ?? false;
}

function nodeFromEditor(node: PMNode): PMNode | null {
  if (node.type === "unknownBlock" || node.type === "unknownInline") {
    return (node.attrs?.original as PMNode) ?? null;
  }

  if (node.type === "text") {
    if (node.marks?.some((m) => m.type === "deletion")) {
      throw new Error("unresolved deletion suggestion in document. Accept or reject all suggestions before pushing.");
    }
    const marks = node.marks?.map(markFromEditor).filter((m): m is PMMark => m !== null);
    return stripUndefined({
      type: "text",
      text: node.text,
      marks: marks && marks.length > 0 ? marks : undefined,
    });
  }

  const name = NODE_NAME_FROM_EDITOR[node.type] ?? node.type;

  if (RAW_ATTR_NODES.has(node.type)) {
    const raw = (node.attrs?.raw as Record<string, unknown>) ?? undefined;
    return stripUndefined({
      type: name,
      attrs: raw && Object.keys(raw).length > 0 ? raw : undefined,
      content: mapContent(node.content),
    });
  }

  return stripUndefined({
    type: name,
    attrs: node.attrs ? pruneNullAttrs(attrsFromEditor(node.type, node.attrs) ?? {}) : undefined,
    content: mapContent(node.content),
  });
}

function mapContent(content: PMNode[] | undefined): PMNode[] | undefined {
  if (!content) return undefined;
  const mapped = content.map(nodeFromEditor).filter((n): n is PMNode => n !== null);
  return mapped;
}

/** Deep-equal on plain JSON, reporting the first diverging path (for the fidelity harness). */
export function diffJson(a: unknown, b: unknown, path = "$"): string | null {
  if (a === b) return null;
  if (typeof a !== typeof b) return `${path}: type ${typeof a} vs ${typeof b}`;
  if (a === null || b === null) return `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return `${path}: array vs non-array`;
    if (a.length !== b.length) return `${path}: length ${a.length} vs ${b.length}`;
    for (let i = 0; i < a.length; i++) {
      const d = diffJson(a[i], b[i], `${path}[${i}]`);
      if (d) return d;
    }
    return null;
  }
  if (typeof a === "object") {
    const ka = Object.keys(a as object).sort();
    const kb = Object.keys(b as object).sort();
    for (const k of new Set([...ka, ...kb])) {
      const d = diffJson(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${path}.${k}`,
      );
      if (d) return d;
    }
    return null;
  }
  return `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
}
