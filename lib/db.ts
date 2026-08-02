import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/crypto";
import type { SubstackConfig } from "@/lib/substack/client";

/**
 * Service-role Supabase client — server only. All tables have RLS enabled
 * with no anon policies; every access path goes through our API routes.
 */

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
    client = createClient(url, serviceKey, { auth: { persistSession: false } });
  }
  return client;
}

export async function getSubstackConfig(): Promise<SubstackConfig | null> {
  const { data, error } = await db().from("settings").select("subdomain, cookie_ciphertext").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (!data || !data.cookie_ciphertext) return null;
  return { subdomain: data.subdomain, connectSid: decrypt(data.cookie_ciphertext) };
}
