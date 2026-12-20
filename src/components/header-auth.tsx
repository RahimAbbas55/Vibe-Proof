import Link from "next/link";
import { getCurrentUser } from "@/lib/supabase/server";

/** "Dashboard" for signed-in users, "Sign in" + "Get started" otherwise. Reads cookies, so it renders behind a Suspense boundary. */
export async function HeaderAuth() {
  const user = await getCurrentUser();
  if (user) {
    return (
      <Link
        href="/dashboard"
        className="rounded-full bg-emerald-500 px-4 py-1.5 font-medium text-emerald-950 hover:bg-emerald-400"
      >
        Dashboard
      </Link>
    );
  }
  return (
    <>
      <Link href="/login" className="hover:text-foreground">
        Sign in
      </Link>
      <Link
        href="/login?mode=signup"
        className="rounded-full bg-emerald-500 px-4 py-1.5 font-medium text-emerald-950 hover:bg-emerald-400"
      >
        Get started
      </Link>
    </>
  );
}
