/**
 * Server-side client for Substack's internal (unofficial) API.
 *
 * Auth is the user's `connect.sid` browser session cookie. Endpoints and
 * body shapes are reverse-engineered and may change without notice; see
 * https://github.com/AnthonyDavidAdams/substack-api-reference
 *
 * NEVER import this from client components — the cookie is account-wide.
 */

import type { PMNode } from "@/lib/editor/convert";

export type SubstackConfig = {
  /** Publication subdomain, e.g. "mynewsletter" for mynewsletter.substack.com */
  subdomain: string;
  /** Raw value of the connect.sid cookie (URL-encoded form, as copied from devtools) */
  connectSid: string;
};

export type DraftSummary = {
  id: number;
  draft_title: string | null;
  draft_subtitle: string | null;
  post_date: string | null;
  draft_updated_at: string | null;
  is_published: boolean | null;
  type: string | null;
  audience?: string | null;
  email_sent_at?: string | null;
  /** Present on published posts in some API responses. */
  reactions?: Record<string, number> | null;
  comment_count?: number | null;
};

export type Draft = DraftSummary & {
  draft_body: string; // stringified ProseMirror JSON
  [key: string]: unknown;
};

export class SubstackError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

function baseUrl(cfg: SubstackConfig) {
  return `https://${cfg.subdomain}.substack.com/api/v1`;
}

async function request<T>(cfg: SubstackConfig, path: string, init?: RequestInit): Promise<T> {
  // Substack renamed its session cookie from connect.sid to substack.sid;
  // send the value under both names so either server generation accepts it.
  const res = await fetch(`${baseUrl(cfg)}${path}`, {
    ...init,
    headers: {
      Cookie: `substack.sid=${cfg.connectSid}; connect.sid=${cfg.connectSid}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) {
    throw new SubstackError(
      "Substack rejected the session cookie. It is wrong or expired, so copy a fresh substack.sid value and reconnect.",
      res.status,
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new SubstackError(`Substack API ${res.status} on ${path}: ${body.slice(0, 300)}`, res.status);
  }
  return res.json() as Promise<T>;
}

/**
 * Substack has returned drafts both as a bare array and wrapped in an object
 * (`{posts: [...]}`, `{drafts: [...]}`, …) depending on account/API version,
 * so unwrap defensively rather than assuming a shape.
 */
function asDraftArray(payload: unknown): DraftSummary[] {
  if (Array.isArray(payload)) return payload as DraftSummary[];
  if (payload && typeof payload === "object") {
    for (const key of ["posts", "drafts", "results", "items", "data"]) {
      const value = (payload as Record<string, unknown>)[key];
      if (Array.isArray(value)) return value as DraftSummary[];
    }
    // Last resort: any array-valued property whose entries look like drafts.
    for (const value of Object.values(payload as Record<string, unknown>)) {
      if (Array.isArray(value) && value.every((v) => v && typeof v === "object" && "id" in v)) {
        return value as DraftSummary[];
      }
    }
  }
  throw new SubstackError(
    `Unexpected drafts response from Substack (got ${payload === null ? "null" : typeof payload}). The API shape may have changed.`,
    502,
  );
}

/** Substack rejects limit values above 25, so page in chunks of 25. */
const DRAFTS_PAGE_SIZE = 25;

const postManagementPath = (kind: "drafts" | "published", orderBy: string) => (offset: number) =>
  `/post_management/${kind}?offset=${offset}&limit=${DRAFTS_PAGE_SIZE}&order_by=${orderBy}&order_direction=desc`;

const PM_DRAFTS = postManagementPath("drafts", "draft_updated_at");
const PM_PUBLISHED = postManagementPath("published", "post_date");

/**
 * Draft-list endpoints, newest first. Substack's dashboard uses
 * /post_management/drafts; the older /drafts list (which also included
 * published posts) started rejecting requests without a valid `filter`
 * param, so it is only a fallback.
 */
const DRAFT_LIST_PATHS: ((offset: number) => string)[] = [
  PM_DRAFTS,
  (offset) => `/drafts?limit=${DRAFTS_PAGE_SIZE}${offset ? `&offset=${offset}` : ""}`,
];

/** First page from the first endpoint this account's API accepts. */
async function firstDraftPage(cfg: SubstackConfig): Promise<{ page: DraftSummary[]; pathFor: (offset: number) => string }> {
  let lastError: unknown;
  for (const pathFor of DRAFT_LIST_PATHS) {
    try {
      return { page: asDraftArray(await request<unknown>(cfg, pathFor(0))), pathFor };
    } catch (e) {
      // Auth failures won't improve on another endpoint; surface them now.
      if (e instanceof SubstackError && (e.status === 401 || e.status === 403)) throw e;
      lastError = e;
    }
  }
  throw lastError;
}

/** Pages through `pathFor` until `limit` unique posts; pages after the first are best-effort. */
async function collectPages(
  cfg: SubstackConfig,
  pathFor: (offset: number) => string,
  limit: number,
  firstPage?: DraftSummary[],
): Promise<DraftSummary[]> {
  const all: DraftSummary[] = [];
  const seen = new Set<number>();
  for (let offset = 0; all.length < limit; offset += DRAFTS_PAGE_SIZE) {
    let page: DraftSummary[];
    if (offset === 0 && firstPage) {
      page = firstPage;
    } else {
      try {
        page = asDraftArray(await request<unknown>(cfg, pathFor(offset)));
      } catch {
        // Some API versions dislike the offset param.
        break;
      }
    }
    // Some API versions ignore the offset param and return page 1 again;
    // dedupe by id and stop as soon as a page brings nothing new.
    const fresh = page.filter((d) => !seen.has(d.id));
    fresh.forEach((d) => seen.add(d.id));
    all.push(...fresh);
    if (page.length < DRAFTS_PAGE_SIZE || fresh.length === 0) break;
  }
  return all.slice(0, limit);
}

/** Unpublished drafts plus published posts (the workspace lists both). */
export async function listDrafts(cfg: SubstackConfig, limit = DRAFTS_PAGE_SIZE): Promise<DraftSummary[]> {
  const first = await firstDraftPage(cfg);
  const drafts = await collectPages(cfg, first.pathFor, limit, first.page);
  if (first.pathFor !== PM_DRAFTS) return drafts;

  // /post_management/drafts excludes published posts; fill the rest of `limit` with them.
  if (drafts.length >= limit) return drafts;
  const published = await collectPages(cfg, PM_PUBLISHED, limit - drafts.length);
  const ids = new Set(drafts.map((d) => d.id));
  return [...drafts, ...published.filter((d) => !ids.has(d.id)).map((d) => ({ ...d, is_published: true }))];
}

export async function getDraft(cfg: SubstackConfig, id: number): Promise<Draft> {
  return request<Draft>(cfg, `/drafts/${id}`);
}

/** Parse a draft's body into ProseMirror JSON. */
export function parseDraftBody(draft: Draft): PMNode {
  if (!draft.draft_body) throw new Error(`draft ${draft.id} has an empty body`);
  return JSON.parse(draft.draft_body) as PMNode;
}

/**
 * Update ONLY the body (and optionally title/subtitle) of an existing draft.
 * We deliberately send the minimal field set to avoid clobbering metadata.
 */
export async function updateDraftBody(
  cfg: SubstackConfig,
  id: number,
  body: PMNode,
  extra?: { draft_title?: string; draft_subtitle?: string },
): Promise<Draft> {
  return request<Draft>(cfg, `/drafts/${id}`, {
    method: "PUT",
    body: JSON.stringify({ draft_body: JSON.stringify(body), ...extra }),
  });
}

/**
 * Upload an image to Substack's S3 bucket. Substack silently strips any
 * image src not on their bucket, so every image added during review must
 * pass through here before push-back.
 */
export async function uploadImage(cfg: SubstackConfig, dataUri: string): Promise<{ url: string }> {
  return request<{ url: string }>(cfg, `/image`, {
    method: "POST",
    body: JSON.stringify({ image: dataUri }),
  });
}

/** Cheap auth check: can we list drafts? */
export async function checkCookieHealth(cfg: SubstackConfig): Promise<{ ok: boolean; error?: string }> {
  try {
    await listDrafts(cfg, 1);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
