import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env";

/**
 * Supabase client acting as the signed-in user, for Server Components,
 * Server Actions and Route Handlers. Create a new one per request.
 */
export async function supabaseServer() {
  const cookieStore = await cookies();

  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't set cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}

/** The signed-in user's id and email, or null. Verifies the token with Supabase. */
export async function getCurrentUser(): Promise<{ id: string; email: string | null } | null> {
  // Supabase checks token expiry with Date.now(). Mark this as request-time work so
  // Cache Components never tries to prerender or prefetch it.
  await connection();
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}
