import type { ProofreadStorage } from "./types";
import { redisStorage } from "./redis";
import { supabaseStorage } from "./supabase";
import { decrypt } from "@/lib/crypto";
import type { SubstackConfig } from "@/lib/substack/client";

export type { CommentRow, SessionRow, SessionSummary, SettingsRow } from "./types";

/**
 * Pick the storage backend from the environment:
 *  - Upstash Redis (KV_REST_API_URL / UPSTASH_REDIS_REST_URL) — recommended,
 *    provision through the Vercel Marketplace, no extra account needed.
 *  - Supabase (SUPABASE_URL) — original Postgres backend.
 */
export function storage(): ProofreadStorage {
  if (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) return redisStorage;
  if (process.env.SUPABASE_URL) return supabaseStorage;
  throw new Error(
    "No storage backend configured: set KV_REST_API_URL/KV_REST_API_TOKEN (Upstash Redis) or SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY",
  );
}

export async function getSubstackConfig(): Promise<SubstackConfig | null> {
  const settings = await storage().getSettings();
  if (!settings?.cookieCiphertext) return null;
  return { subdomain: settings.subdomain, connectSid: decrypt(settings.cookieCiphertext) };
}
