"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCard,
  Database,
  FileText,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { resetAnalytics, track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

export interface SidebarUser {
  email: string | null;
  isPro: boolean;
  /** Already formatted, e.g. "Renews 18 Jan 2027" or "Ends 18 Jan 2027". */
  planNote: string | null;
  reportCount: number;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  pro?: boolean;
  badge?: number;
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/scan") return pathname === "/scan";
  if (href === "/reports") return pathname === "/reports" || pathname.startsWith("/scan/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function initials(email: string | null): string {
  const name = (email ?? "?").split("@")[0].replace(/[^a-zA-Z]/g, "");
  return (name.slice(0, 2) || "?").toUpperCase();
}

function NavLink({
  item,
  active,
  locked,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  locked: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={() => {
        if (locked) track("locked_feature_clicked", { feature: item.href.slice(1), placement: "sidebar" });
        onNavigate?.();
      }}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-colors",
        active
          ? "border-emerald-500/40 bg-emerald-500/10 font-medium text-foreground"
          : "border-transparent text-muted-foreground hover:bg-muted/50 hover:text-foreground",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", active && "text-emerald-400")} aria-hidden />
      <span className="flex-1">{item.label}</span>
      {item.pro &&
        (locked ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <Lock className="size-3" aria-hidden />
            Pro
          </span>
        ) : (
          <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300">Pro</span>
        ))}
      {!item.pro && item.badge ? (
        <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <span className="size-1.5 rounded-full bg-emerald-400" aria-hidden />
          {item.badge}
        </span>
      ) : null}
      {locked && <span className="sr-only">(locked, Pro feature)</span>}
    </Link>
  );
}

function SidebarBody({ user, pathname, onNavigate }: { user: SidebarUser; pathname: string; onNavigate?: () => void }) {
  const main: NavItem[] = [
    { href: "/dashboard", label: "Overview", icon: LayoutGrid },
    { href: "/scan", label: "New scan", icon: ScanSearch },
    { href: "/reports", label: "Reports", icon: FileText, badge: user.reportCount },
  ];
  const pro: NavItem[] = [{ href: "/deep-scan", label: "Deep scan", icon: Database, pro: true }];
  const account: NavItem[] = [{ href: "/account", label: "Plan & billing", icon: CreditCard }];

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard" className="flex items-center gap-2 px-2 pt-2 text-lg font-semibold tracking-tight">
        <ShieldCheck className="size-6 text-emerald-400" aria-hidden />
        Vibeproof
      </Link>

      <div className="flex items-center gap-3 rounded-xl px-2">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full border-2 bg-background text-sm font-semibold",
            user.isPro ? "border-emerald-400" : "border-border",
          )}
          aria-hidden
        >
          {initials(user.email)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{user.email}</span>
          <span className={cn("block text-xs", user.isPro ? "text-emerald-300" : "text-muted-foreground")}>
            {user.isPro ? "Pro plan" : "Free plan"}
          </span>
        </span>
      </div>

      <nav aria-label="Main" className="flex flex-1 flex-col gap-6">
        <div className="space-y-1">
          {main.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} locked={false} onNavigate={onNavigate} />
          ))}
        </div>
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/70 uppercase">Pro tools</p>
          {pro.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} locked={!user.isPro} onNavigate={onNavigate} />
          ))}
        </div>
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground/70 uppercase">Account</p>
          {account.map((item) => (
            <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} locked={false} onNavigate={onNavigate} />
          ))}
        </div>
      </nav>

      {user.isPro ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm">
          <p className="flex items-center gap-1.5 font-medium text-emerald-300">
            <Sparkles className="size-4" aria-hidden />
            Pro is active
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{user.planNote ?? "Every report and tool unlocked."}</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 p-4 text-emerald-950">
          <p className="font-semibold">Unlock Pro</p>
          <p className="mt-1 text-xs text-emerald-950/80">Deep scan, every report unlocked and unlimited scans.</p>
          <form action="/api/checkout" method="post" className="mt-3" data-placement="sidebar">
            <input type="hidden" name="plan" value="pro" />
            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-950 px-3 py-2 text-sm font-semibold text-emerald-50 hover:bg-emerald-900"
            >
              Go Pro · $19/month
            </button>
          </form>
        </div>
      )}

      <form action={signOut} onSubmit={() => resetAnalytics()}>
        <button
          type="submit"
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          <LogOut className="size-[18px]" aria-hidden />
          Sign out
        </button>
      </form>
    </div>
  );
}

export function AppSidebar({ user }: { user: SidebarUser }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 border-r border-border/60 bg-card/30 md:block">
        <SidebarBody user={user} pathname={pathname} />
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border/60 bg-background/90 px-4 backdrop-blur md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
          <ShieldCheck className="size-5 text-emerald-400" aria-hidden />
          Vibeproof
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="rounded-lg p-2 hover:bg-muted"
        >
          <Menu className="size-5" aria-hidden />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto border-r border-border/60 bg-background">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
              className="absolute top-4 right-3 rounded-lg p-2 hover:bg-muted"
            >
              <X className="size-5" aria-hidden />
            </button>
            <SidebarBody user={user} pathname={pathname} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
