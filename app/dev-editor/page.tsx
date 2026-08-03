"use client";

/**
 * Dev-only editor smoke test — mounts ReviewEditor on the fidelity fixture
 * with no backend. Not linked from anywhere; returns 404 in production.
 */

import { notFound } from "next/navigation";
import { useState } from "react";
import ReviewEditor, { type CommentRow } from "@/components/ReviewEditor";
import type { PMNode } from "@/lib/editor/convert";

const FIXTURE_EDITOR_DOC: PMNode = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "A heading" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Plain, " },
        { type: "text", text: "bold", marks: [{ type: "bold" }] },
        { type: "text", text: ", a footnote" },
        { type: "footnoteAnchor", attrs: { raw: { number: 1 } } },
        { type: "text", text: " and some prose to edit. " },
        {
          type: "text",
          text: "A pre-existing suggested insertion. ",
          marks: [{ type: "insertion", attrs: { "data-op-user-id": "Friend", "data-op-user-nickname": "Friend" } }],
        },
        {
          type: "text",
          text: "A pre-existing suggested deletion. ",
          marks: [{ type: "deletion", attrs: { "data-op-user-id": "Friend", "data-op-user-nickname": "Friend" } }],
        },
        { type: "text", text: "Try deleting this sentence." },
      ],
    },
    {
      type: "bulletList",
      content: [
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "item one" }] }] },
        { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "item two" }] }] },
      ],
    },
    { type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: "quoted wisdom" }] }] },
    { type: "horizontalRule" },
    { type: "unknownBlock", attrs: { original: { type: "subscribeWidget", attrs: {} } } },
    {
      type: "footnote",
      attrs: { raw: { number: 1 } },
      content: [{ type: "paragraph", content: [{ type: "text", text: "the footnote text, edit me too" }] }],
    },
  ],
};

export default function DevEditorPage() {
  const [role, setRole] = useState<"guest" | "owner">("guest");

  if (process.env.NODE_ENV === "production") notFound();

  return (
    <div>
      <div className="fixed bottom-4 right-4 z-50">
        <button
          onClick={() => setRole(role === "guest" ? "owner" : "guest")}
          className="btn-ghost bg-white px-3 py-1.5 text-sm shadow-md"
        >
          Viewing as: {role} (click to switch)
        </button>
      </div>
      <ReviewEditor
        key={role}
        initialDoc={FIXTURE_EDITOR_DOC}
        title="Dev fixture draft"
        comments={[]}
        userName={role === "guest" ? "Friend" : "Author"}
        role={role}
        onSaveDoc={async (doc) => {
          console.log("save", doc);
        }}
        onAddComment={async (markId, body, parentId) => {
          const row: CommentRow = {
            id: crypto.randomUUID(),
            markId,
            authorName: role === "guest" ? "Friend" : "Author",
            body,
            resolved: false,
            createdAt: new Date().toISOString(),
            parentId: parentId ?? null,
          };
          console.log("comment", row);
          return row;
        }}
        onResolveComment={async () => {}}
      />
    </div>
  );
}
