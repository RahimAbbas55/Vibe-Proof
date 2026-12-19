import "server-only";
import { createHash } from "node:crypto";
import { serverEnv } from "@/lib/env";
import { getFix, type Fix } from "@/lib/scanner/fixes";
import type { Finding, FindingCategory, Grade, ScanResult, Severity, SeverityCounts } from "@/lib/scanner/types";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Database row shape of public.scans. */
interface ScanRow {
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
export async function countRecentScans(ipHash: string, minutes: number): Promise<number> {
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { count, error } = await supabaseAdmin()
    .from("scans")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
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
