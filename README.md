# ✍️ Proofread

Google-Docs-style proofreading for Substack drafts — as a public web app
anyone can use. Authors connect their Substack, share a link, friends suggest
edits (tracked changes) and comment in the browser, and the author pushes the
result back into the same Substack draft — footnotes, headers, and images
intact.

## How it works

Substack's editor is ProseMirror and its (unofficial) API exposes drafts as
ProseMirror JSON. This app pulls a draft, edits it in TipTap (also
ProseMirror) so the document never leaves its native format, then writes it
back via `PUT /api/v1/drafts/{id}`. A fidelity harness proves the round trip
is lossless.

- **Landing page** (`/`) — authors connect by pasting their publication
  subdomain + `substack.sid` cookie (named `connect.sid` on older accounts;
  the client sends the value under both names). **The cookie is stored only in the
  author's browser** (localStorage) and sent per-request to list, pull, or
  push drafts. The server never persists credentials.
- **Guest page** (`/p/<shareToken>`) — no account; suggestion mode is locked
  on; Substack-style formatting toolbar; comments in a sidebar; autosave.
- **Review page** (`/review/<id>#<ownerToken>`) — the author accepts/rejects
  suggestions, resolves comments, then pushes to Substack. The owner token is
  minted at session creation and lives in the author's browser (and the URL
  fragment, which never reaches the server).

## Storage & abuse controls

Upstash Redis stores only documents and comments. Sessions expire after 60
days of inactivity. Per-IP rate limits on draft listing, session creation,
and pushes; 900KB document cap.

## Setup

1. `npm install`
2. Provision Upstash Redis via the Vercel Marketplace (or set
   `KV_REST_API_URL`/`KV_REST_API_TOKEN` yourself — see `.env.example`).
3. `npm run dev`

## Fidelity harness

```bash
npx tsx scripts/fidelity.ts fixture                 # synthetic doc
npx tsx scripts/fidelity.ts file body.json          # saved draft_body JSON
SUBSTACK_SUBDOMAIN=you SUBSTACK_SID=s%3A... \
  npx tsx scripts/fidelity.ts live                  # round-trip every real draft (read-only)
```

Run `live` after any Substack editor change — it doubles as a canary for the
unofficial API.

## Caveats

- Uses Substack's **internal, unofficial API** — it can change without
  notice. Each author uses their own cookie, so any breakage or enforcement
  is per-account; make sure users understand what they're pasting.
- Formatting changes (bolding existing text, etc.) apply directly rather than
  as tracked suggestions — only text insertions/deletions are tracked.
- Concurrent edits are last-write-wins (fine for a handful of friends
  proofreading asynchronously; suggestions are non-destructive marks anyway).
