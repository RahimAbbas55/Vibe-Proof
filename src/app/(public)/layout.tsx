import { Suspense } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { HeaderAuth } from "@/components/header-auth";

/** Signed-out pages: landing, sign in and password reset. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <ShieldCheck className="size-5 text-emerald-400" aria-hidden />
            Vibeproof
          </Link>
          <nav className="flex items-center gap-3 text-sm whitespace-nowrap text-muted-foreground sm:gap-5">
            <Link href="/#checks" className="hidden hover:text-foreground sm:inline">
              What we check
            </Link>
            <Link href="/#pricing" className="hidden hover:text-foreground sm:inline">
              Pricing
            </Link>
            <Suspense fallback={<span className="w-20" aria-hidden />}>
              <HeaderAuth />
            </Suspense>
          </nav>
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="border-t border-border/60 py-8 text-center text-xs text-muted-foreground">
        Vibeproof only reads what any browser can already see on your site. Scan apps you own.
      </footer>
    </>
  );
}
