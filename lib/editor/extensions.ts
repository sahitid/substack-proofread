import { Node, Mark } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import TrackChangeExtension from "@/lib/editor/trackchange";

/**
 * TipTap schema mirroring Substack's editor, plus review-only marks.
 * Shared by the browser editor AND the headless fidelity harness — keep
 * everything here DOM-optional.
 */

type RawAttrs = Record<string, unknown>;

/** Substack's captionedImage wrapper: contains an image2 (and possibly caption-ish children). */
export const CaptionedImage = Node.create({
  name: "captionedImage",
  group: "block",
  content: "(image2 | unknownBlock)+",
  addAttributes() {
    return { raw: { default: {} } };
  },
  renderHTML() {
    return ["figure", { class: "captioned-image" }, 0];
  },
});

export const Image2 = Node.create({
  name: "image2",
  group: "block",
  atom: true,
  draggable: false,
  addAttributes() {
    return { raw: { default: {} } };
  },
  renderHTML({ node }) {
    const raw = node.attrs.raw as RawAttrs;
    return [
      "img",
      {
        src: (raw.src as string) ?? "",
        alt: (raw.alt as string) ?? "",
        class: "substack-image",
      },
    ];
  },
});

/** Inline footnote reference, e.g. the superscript ¹ in running text. */
export const FootnoteAnchor = Node.create({
  name: "footnoteAnchor",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { raw: { default: {} } };
  },
  renderHTML({ node }) {
    const raw = node.attrs.raw as RawAttrs;
    const label = raw.number ?? raw.id ?? "*";
    return ["sup", { class: "footnote-anchor" }, `[${String(label)}]`];
  },
});

/** Footnote body block (lives at the end of the document; content is editable). */
export const Footnote = Node.create({
  name: "footnote",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return { raw: { default: {} } };
  },
  renderHTML({ node }) {
    const raw = node.attrs.raw as RawAttrs;
    const label = raw.number ?? raw.id ?? "*";
    return ["div", { class: "footnote", "data-footnote": String(label) }, 0];
  },
});

export const Paywall = Node.create({
  name: "paywall",
  group: "block",
  atom: true,
  selectable: false,
  addAttributes() {
    return { raw: { default: {} } };
  },
  renderHTML() {
    return ["div", { class: "paywall-divider", contenteditable: "false" }, "— paywall: content below is subscriber-only —"];
  },
});

/** Verbatim passthrough for Substack blocks we don't model (embeds, buttons, polls…). */
export const UnknownBlock = Node.create({
  name: "unknownBlock",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { original: { default: {} } };
  },
  renderHTML({ node }) {
    const original = node.attrs.original as { type?: string };
    return [
      "div",
      { class: "unknown-block", contenteditable: "false" },
      `⟦ ${original?.type ?? "embedded"} block — preserved, not editable here ⟧`,
    ];
  },
});

export const UnknownInline = Node.create({
  name: "unknownInline",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return { original: { default: {} } };
  },
  renderHTML({ node }) {
    const original = node.attrs.original as { type?: string };
    return ["span", { class: "unknown-inline", contenteditable: "false" }, `⟦${original?.type ?? "?"}⟧`];
  },
});

/** Verbatim passthrough for marks we don't model. */
export const RawMark = Mark.create({
  name: "rawMark",
  addAttributes() {
    return { original: { default: {} } };
  },
  renderHTML() {
    return ["span", { class: "raw-mark" }, 0];
  },
});

/** Google-Docs-style comment anchor; comment text lives in the database. */
export const CommentMark = Mark.create({
  name: "comment",
  inclusive: false,
  excludes: "",
  addAttributes() {
    return { id: { default: null } };
  },
  renderHTML({ mark }) {
    return ["span", { class: "comment-mark", "data-comment-id": mark.attrs.id as string }, 0];
  },
});

export const substackNodes = [
  CaptionedImage,
  Image2,
  FootnoteAnchor,
  Footnote,
  Paywall,
  UnknownBlock,
  UnknownInline,
  RawMark,
  CommentMark,
];

/**
 * Full extension list for a live editor.
 * `trackChanges: true` forces suggestion mode on (guest view).
 */
export function editorExtensions(opts: {
  trackChanges: boolean;
  userId: string;
  userName: string;
}) {
  return [
    StarterKit.configure({
      underline: false,
      // Doc/paragraph/text/heading/blockquote/codeBlock/lists/hr/hardBreak
      // and bold/italic/strike/code/link all match Substack via convert.ts.
    }),
    ...substackNodes,
    TrackChangeExtension.configure({
      enabled: opts.trackChanges,
      dataOpUserId: opts.userId,
      dataOpUserNickname: opts.userName,
    }),
  ];
}

/** Schema-only extension list for the headless fidelity harness. */
export function schemaExtensions() {
  return editorExtensions({ trackChanges: false, userId: "harness", userName: "harness" });
}
