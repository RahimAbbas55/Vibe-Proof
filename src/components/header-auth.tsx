import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";

/** "Account" for signed-in users, "Sign in" otherwise. Reads cookies, so it renders behind a Suspense boundary. */
export async function HeaderAuth() {
  const user = await getCurrentUser();
  return user ? (
    <Link href="/account" className="hover:text-foreground">
      Account
    </Link>
  ) : (
    <Link href="/login" className="hover:text-foreground">
      Sign in
    </Link>
  );
}
