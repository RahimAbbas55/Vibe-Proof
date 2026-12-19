import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { HeaderAuth } from "@/components/header-auth";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Vibeproof: is your vibe-coded app leaking secrets?",
    template: "%s · Vibeproof",
  },
  description:
    "Paste your app's URL and find leaked API keys, exposed databases and missing security headers in 30 seconds. Copy-paste fixes for Cursor, Lovable and Bolt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <header className="border-b border-border/60">
          <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-5">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <ShieldCheck className="size-5 text-emerald-400" aria-hidden />
              Vibeproof
            </Link>
            <nav className="flex items-center gap-5 text-sm text-muted-foreground">
              <Link href="/#pricing" className="hover:text-foreground">
                Pricing
              </Link>
              <Suspense fallback={<span className="w-12" aria-hidden />}>
                <HeaderAuth />
              </Suspense>
            </nav>
          </div>
        </header>
        <div className="flex flex-1 flex-col">{children}</div>
        <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
          Vibeproof only reads what any browser can already see on your site. Scan apps you own.
        </footer>
      </body>
    </html>
  );
}
