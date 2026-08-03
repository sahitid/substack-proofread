import type { ProofreadStorage } from "./types";
import { redisStorage } from "./redis";

export type { CommentRow, SessionRow } from "./types";

export function storage(): ProofreadStorage {
  if (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) return redisStorage;
  throw new Error("No storage backend configured: set KV_REST_API_URL/KV_REST_API_TOKEN (Upstash Redis)");
}
