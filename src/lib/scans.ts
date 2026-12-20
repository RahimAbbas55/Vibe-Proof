import "server-only";
import { createHash } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { getFix, type Fix } from "@/lib/scanner/fixes";
import type { Finding, FindingCategory, Grade, ScanResult, Severity, SeverityCounts } from "@/lib/scanner/types";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Database row shape of public.scans. */
export interface ScanRow {
  id: string;
  user_id: string | null;
  requested_url: string;
  final_url: string;
  hostname: string;
  page_title: string | null;
  score: number;
  grade: Grade;
  counts: SeverityCounts;
  findings: Finding[];
  stack: string[];
  stats: ScanResult["stats"];
  duration_ms: number;
  is_demo: boolean;
  unlocked_at: string | null;
  unlocked_by: string | null;
  created_at: string;
}

/** What a locked report shows for free: what's wrong and why it matters, not where or how to fix it. */
export interface LockedFinding {
  id: string;
  ruleId: string;
  title: string;
  severity: Severity;
  category: FindingCategory;
  description: string;
  locked: true;
}

export interface UnlockedFinding extends Finding {
  locked: false;
  fix: Fix;
}

export type ReportFinding = LockedFinding | UnlockedFinding;

/** A scan as sent to the browser. Locked findings never include evidence, locations or fixes. */
export interface ScanReport {
  id: string;
  ownerId: string | null;
  url: string;
  hostname: string;
  pageTitle: string | null;
  score: number;
  grade: Grade;
  counts: SeverityCounts;
  stack: string[];
  stats: ScanResult["stats"];
  durationMs: number;
  scannedAt: string;
  isDemo: boolean;
  /** True when every finding is unlocked (report bought, or the viewer is on Pro). */
  unlocked: boolean;
  findings: ReportFinding[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Salted SHA-256 of an IP address. We never store raw IPs. */
export function hashIp(ip: string): string {
  return createHash("sha256").update(`${serverEnv.ipHashSalt}:${ip}`).digest("hex");
}

export async function saveScan(
  result: ScanResult,
  meta: { userId: string | null; ipHash: string | null; isDemo: boolean },
): Promise<string> {
  const { data, error } = await supabaseAdmin()
    .from("scans")
    .insert({
      user_id: meta.userId,
      requested_url: result.requestedUrl,
      final_url: result.finalUrl,
      hostname: result.hostname,
      page_title: result.pageTitle,
      score: result.score,
      grade: result.grade,
      counts: result.counts,
      findings: result.findings,
      stack: result.stack,
      stats: result.stats,
      duration_ms: result.durationMs,
      is_demo: meta.isDemo,
      ip_hash: meta.ipHash,
    })
    .select("id")
    .single();

  if (error) throw new Error(`Failed to save scan: ${error.message}`);
  return data.id as string;
}

/** Number of non-demo scans from this IP hash in the last `minutes`. */
/** Real (non-demo) scans in the last `minutes`, by visitor IP (free limit) or by account (Pro fair use). */
export async function countRecentScans(
  by: { ipHash: string } | { userId: string },
  minutes: number,
): Promise<number> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const query = supabaseAdmin().from("scans").select("id", { count: "exact", head: true });
  const { count, error } = await ("userId" in by ? query.eq("user_id", by.userId) : query.eq("ip_hash", by.ipHash))
    .eq("is_demo", false)
    .gte("created_at", since);

  if (error) throw new Error(`Failed to count scans: ${error.message}`);
  return count ?? 0;
}

export async function getScanRow(id: string): Promise<ScanRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await supabaseAdmin().from("scans").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Failed to load scan: ${error.message}`);
  return (data as ScanRow | null) ?? null;
}

/**
 * Marks a single report as bought. Idempotent: a webhook retry or the
 * success-page fallback running after the webhook changes nothing.
 */
export async function markScanUnlocked(scanId: string, userId: string | null, checkoutSessionId: string): Promise<void> {
  const { error } = await supabaseAdmin()
    .from("scans")
    .update({
      unlocked_at: new Date().toISOString(),
      unlocked_by: userId,
      stripe_checkout_session_id: checkoutSessionId,
    })
    .eq("id", scanId)
    .is("unlocked_at", null);
  if (error) throw new Error(`Failed to unlock scan: ${error.message}`);
}

export interface ScanSummary {
  id: string;
  hostname: string;
  score: number;
  grade: Grade;
  isDemo: boolean;
  unlocked: boolean;
  createdAt: string;
}

/** The user's recent scans: ones they ran or bought. */
export async function listUserScans(userId: string, limit = 20): Promise<ScanSummary[]> {
  const { data, error } = await supabaseAdmin()
    .from("scans")
    .select("id, hostname, score, grade, is_demo, unlocked_at, created_at")
    .or(`user_id.eq.${userId},unlocked_by.eq.${userId}`)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Failed to list scans: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id as string,
    hostname: r.hostname as string,
    score: r.score as number,
    grade: r.grade as Grade,
    isDemo: r.is_demo as boolean,
    unlocked: r.unlocked_at !== null,
    createdAt: r.created_at as string,
  }));
}

/**
 * The finding given away free as a sample of the paid report: the least severe
 * real issue, so the critical ones stay behind the paywall. None when there's
 * only one finding.
 */
function freeSampleId(findings: Finding[]): string | null {
  const real = findings.filter((f) => f.severity !== "info");
  if (real.length < 2) return null;
  return real[real.length - 1].id; // findings are stored most severe first
}

/** Builds the browser-safe report. Paid details are only included when `unlocked` (or for the free sample). */
export function toReport(row: ScanRow, unlocked: boolean): ScanReport {
  const sampleId = unlocked ? null : freeSampleId(row.findings);

  const findings: ReportFinding[] = row.findings.map((f) => {
    if (unlocked || f.id === sampleId) {
      return { ...f, locked: false, fix: getFix({ ...f, stack: row.stack }) };
    }
    return {
      id: f.id,
      ruleId: f.ruleId,
      title: f.title,
      severity: f.severity,
      category: f.category,
      description: f.description,
      locked: true,
    };
  });

  return {
    id: row.id,
    ownerId: row.user_id,
    url: row.final_url,
    hostname: row.hostname,
    pageTitle: row.page_title,
    score: row.score,
    grade: row.grade,
    counts: row.counts,
    stack: row.stack,
    stats: row.stats,
    durationMs: row.duration_ms,
    scannedAt: row.created_at,
    isDemo: row.is_demo,
    unlocked,
    findings,
  };
}

/** How many scans the user has run or bought, for the sidebar badge. */
export async function countUserScans(userId: string): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from("scans")
    .select("id", { count: "exact", head: true })
    .or(`user_id.eq.${userId},unlocked_by.eq.${userId}`);
  if (error) throw new Error(`Failed to count scans: ${error.message}`);
  return count ?? 0;
}
