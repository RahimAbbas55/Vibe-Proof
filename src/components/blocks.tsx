import Link from "next/link";
import { Check, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Page title area used across the signed-in app. */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="text-sm text-muted-foreground">{eyebrow}</p>}
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  );
}

/** Wrapper for signed-in pages: consistent width and padding. */
export function AppPage({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <main className={cn("mx-auto w-full space-y-8 px-5 py-8 sm:px-8 sm:py-10", wide ? "max-w-6xl" : "max-w-4xl")}>
      {children}
    </main>
  );
}

/** Dark card with a fading dotted texture, for the hero number on a page. */
export function DotCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("relative overflow-hidden rounded-3xl border border-border/60 bg-card/40 p-6 sm:p-8", className)}>
      <div className="dot-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative">{children}</div>
    </section>
  );
}

export type RowStatus = "done" | "locked" | "todo";

/** The ring on the right of a status row: filled with a tick, a lock, or empty. */
export function StatusRing({ status }: { status: RowStatus }) {
  if (status === "done") {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-emerald-950">
        <Check className="size-4" strokeWidth={3} aria-hidden />
        <span className="sr-only">Included</span>
      </span>
    );
  }
  if (status === "locked") {
    return (
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-muted-foreground/40 text-muted-foreground">
        <Lock className="size-3.5" aria-hidden />
        <span className="sr-only">Locked</span>
      </span>
    );
  }
  return (
    <span className="size-8 shrink-0 rounded-full border-2 border-emerald-500/60">
      <span className="sr-only">Not done yet</span>
    </span>
  );
}

/** A row with an icon, a title, a subtitle, an optional tag and a status ring. */
export function StatusRow({
  icon: Icon,
  title,
  subtitle,
  tag,
  status,
  href,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  tag?: string;
  status: RowStatus;
  href?: string;
}) {
  const content = (
    <>
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          status === "locked" ? "bg-muted text-muted-foreground" : "bg-emerald-500/15 text-emerald-300",
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{subtitle}</span>
      </span>
      {tag && (
        <span className={cn("text-xs font-medium", status === "locked" ? "text-muted-foreground" : "text-emerald-300")}>
          {tag}
        </span>
      )}
      <StatusRing status={status} />
    </>
  );
  const className = "flex items-center gap-4 rounded-2xl border border-border/60 bg-background/60 px-4 py-3";
  return href ? (
    <Link href={href} className={cn(className, "hover:border-emerald-500/40")}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}

const GRADE_COLOR = {
  A: "text-emerald-400",
  B: "text-emerald-400",
  C: "text-amber-400",
  D: "text-orange-400",
  F: "text-red-400",
} as const;

export function gradeColor(grade: keyof typeof GRADE_COLOR): string {
  return GRADE_COLOR[grade];
}
