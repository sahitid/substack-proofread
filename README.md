# ✍️ Substack Proofread

Google-Docs-style proofreading for Substack drafts. Share a link with friends;
they suggest edits (tracked changes) and leave comments in the browser; you
accept/reject and push the result back into the same Substack draft — footnotes,
headers, and images intact.

## How it works

Substack's editor is ProseMirror and its (unofficial) API exposes drafts as
ProseMirror JSON. This app pulls a draft, edits it in TipTap (also ProseMirror)
so the document never leaves its native format, then writes it back via
`PUT /api/v1/drafts/{id}`. A fidelity harness proves the round trip is lossless.

- **Dashboard** (`/`) — password-gated; lists your live Substack drafts, one
  click creates a review session + share link.
- **Guest page** (`/p/<token>`) — no account needed; suggestion mode is locked
  on, comments in a sidebar, autosave.
- **Review page** (`/review/<id>`) — accept/reject each suggestion, resolve
  comments, then *Push to Substack draft*. A restore endpoint can put the
  pristine pre-review body back if anything goes wrong.

## Setup

1. `npm install`
2. Pick a storage backend (the app auto-detects from env vars):
   - **Upstash Redis** (recommended): add the Upstash integration from the
     Vercel Marketplace — it injects `KV_REST_API_URL`/`KV_REST_API_TOKEN`.
     No separate account needed.
   - **Supabase**: create a project, run `supabase/migrations/0001_init.sql`,
     set `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.
3. Copy `.env.example` → `.env.local` and fill in the rest:
   - `OWNER_PASSWORD` — your dashboard password
   - `COOKIE_ENCRYPTION_KEY` — `openssl rand -hex 32`
4. `npm run dev`, sign in, open **Settings**, and paste your publication
   subdomain + `connect.sid` cookie (instructions are on the page).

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

- Uses Substack's **internal, unofficial API** — it can change without notice.
- The `connect.sid` cookie grants full account access. It's stored AES-256-GCM
  encrypted, used only server-side, and this app is single-owner by design.
- Substack strips image URLs not hosted on its own bucket; the push step
  re-uploads foreign images automatically.
- Concurrent edits are last-write-wins (fine for a handful of friends
  proofreading asynchronously; suggestions are non-destructive marks anyway).
