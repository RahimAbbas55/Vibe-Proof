import "server-only";
import { getProfile } from "@/lib/billing";
import type { ScanRow } from "@/lib/scans";
import { getCurrentUser } from "@/lib/supabase/server";

export interface Viewer {
  userId: string;
  email: string | null;
  isPro: boolean;
  currentPeriodEnd: string | null;
  /** Set when a Pro subscription has been cancelled and will end on this date. */
  cancelAt: string | null;
  hasBillingAccount: boolean;
}

/** The signed-in user and their plan, or null for anonymous visitors. */
export async function getViewer(): Promise<Viewer | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const profile = await getProfile(user.id);
  const notExpired = !profile?.current_period_end || new Date(profile.current_period_end).getTime() > Date.now();
  return {
    userId: user.id,
    email: user.email,
    isPro: profile?.plan === "pro" && notExpired,
    currentPeriodEnd: profile?.current_period_end ?? null,
    cancelAt: profile?.cancel_at ?? null,
    hasBillingAccount: !!profile?.stripe_customer_id,
  };
}

/**
 * The one rule for who sees a full report: Pro users see every report, and a
 * report someone bought is unlocked for anyone with its (unguessable) link,
 * so the buyer can share it with whoever fixes the app.
 */
export function canViewFullReport(scan: Pick<ScanRow, "unlocked_at">, viewer: Viewer | null): boolean {
  return scan.unlocked_at !== null || !!viewer?.isPro;
}
