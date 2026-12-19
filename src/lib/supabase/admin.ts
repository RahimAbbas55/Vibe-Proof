import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let admin: SupabaseClient | null = null;

/**
 * Service-role client for trusted server code only. It bypasses Row Level
 * Security, so every query must do its own authorisation checks.
 */
export function supabaseAdmin(): SupabaseClient {
  admin ??= createClient(publicEnv.supabaseUrl, serverEnv.supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
