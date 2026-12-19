"use client";

import { checkPassword } from "@/lib/password";
import { cn } from "@/lib/utils";

const BAR_COLOR = ["bg-red-500", "bg-red-500", "bg-amber-400", "bg-emerald-400", "bg-emerald-500"] as const;
const TEXT_COLOR = ["text-red-400", "text-red-400", "text-amber-300", "text-emerald-300", "text-emerald-400"] as const;

/** Live strength meter for a new password. Shows nothing until the user starts typing. */
export function PasswordStrength({ password, email }: { password: string; email?: string }) {
  if (!password) return null;
  const { score, label, hint } = checkPassword(password, email);

  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn("h-1 flex-1 rounded-full", score >= step ? BAR_COLOR[score] : "bg-muted")}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs">
        <span className={cn("font-medium", TEXT_COLOR[score])}>{label}</span>
        {hint && <span className="text-muted-foreground"> · {hint}</span>}
      </p>
    </div>
  );
}
