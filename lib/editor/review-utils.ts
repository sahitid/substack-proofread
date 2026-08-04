import type { Editor } from "@tiptap/react";
import type { PMNode } from "./convert";

/** Contiguous runs of suggested text (insertions or deletions), in doc order. */
export type SuggestionRange = { from: number; to: number };

export function suggestionRanges(editor: Editor): SuggestionRange[] {
  const ranges: SuggestionRange[] = [];
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    const has = node.marks.some((m) => m.type.name === "insertion" || m.type.name === "deletion");
    if (!has) return;
    const from = pos;
    const to = pos + node.nodeSize;
    const last = ranges[ranges.length - 1];
    if (last && from <= last.to + 1) last.to = Math.max(last.to, to);
    else ranges.push({ from, to });
  });
  return ranges;
}

/** Distinct reviewer nicknames present in suggestion marks, stable order. */
export function reviewerNames(editor: Editor): string[] {
  const names = new Set<string>();
  editor.state.doc.descendants((node) => {
    for (const m of node.marks) {
      if (m.type.name === "insertion" || m.type.name === "deletion") {
        const who = m.attrs["data-op-user-nickname"];
        if (who) names.add(String(who));
      }
    }
  });
  return [...names].sort();
}

/** Well-spaced hues for per-reviewer suggestion tinting (orange is the brand). */
export const REVIEWER_HUES = [212, 262, 174, 43, 328, 100];

/**
 * CSS that recolors each reviewer's suggestions when several people have
 * edited: shape keeps meaning (underline = insert, strikethrough = delete),
 * hue says who. Skipped entirely for a single reviewer, where the classic
 * green/red reads best.
 */
export function reviewerStyles(names: string[]): string {
  if (names.length < 2) return "";
  return names
    .filter((n) => !n.includes('"') && !n.includes("\\"))
    .map((name, i) => {
      const h = REVIEWER_HUES[i % REVIEWER_HUES.length];
      return `
.tiptap insert[data-op-user-nickname="${name}"] { background: hsla(${h}, 70%, 45%, 0.13); color: hsl(${h}, 55%, 30%); text-decoration-color: hsla(${h}, 70%, 45%, 0.6); }
.tiptap delete[data-op-user-nickname="${name}"] { background: hsla(${h}, 70%, 45%, 0.10); color: hsl(${h}, 45%, 38%); text-decoration-color: hsla(${h}, 70%, 45%, 0.7); }`;
    })
    .join("\n");
}

export function reviewerHue(names: string[], name: string): number {
  return REVIEWER_HUES[Math.max(0, names.indexOf(name)) % REVIEWER_HUES.length];
}

/**
 * What the document will look like once every pending suggestion is
 * accepted: deletion-marked text drops, insertion marks unwrap, and
 * review-only marks (comments) disappear. Mirrors the server's force-push
 * transform.
 */
export function finalizeForPreview(node: PMNode): PMNode | null {
  if (node.type === "text" && node.marks?.some((m) => m.type === "deletion")) return null;
  const out: PMNode = { ...node };
  if (out.marks) {
    out.marks = out.marks.filter((m) => m.type !== "insertion" && m.type !== "deletion" && m.type !== "comment");
    if (out.marks.length === 0) delete out.marks;
  }
  if (out.content) {
    out.content = out.content.map(finalizeForPreview).filter((n): n is PMNode => n !== null);
  }
  return out;
}
