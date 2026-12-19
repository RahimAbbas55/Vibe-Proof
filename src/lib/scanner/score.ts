import { SEVERITIES, type Grade, type RawFinding, type SeverityCounts } from "./types";

/** Points taken off per finding. */
const PENALTY: Record<keyof SeverityCounts, number> = {
  critical: 40,
  high: 20,
  medium: 7,
  low: 2,
  info: 0,
};

/** The best score possible when at least one finding of this severity exists. */
const CAP: Partial<Record<keyof SeverityCounts, number>> = {
  critical: 35,
  high: 65,
};

export function countBySeverity(findings: Pick<RawFinding, "severity">[]): SeverityCounts {
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, 0])) as SeverityCounts;
  for (const f of findings) counts[f.severity]++;
  return counts;
}

export function gradeFor(score: number): Grade {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "F";
}

/**
 * 0–100, higher is safer. One leaked secret always lands in F territory,
 * no matter how good the headers are.
 */
export function computeScore(findings: Pick<RawFinding, "severity">[]): {
  score: number;
  grade: Grade;
  counts: SeverityCounts;
} {
  const counts = countBySeverity(findings);
  let score = 100;
  for (const severity of SEVERITIES) score -= PENALTY[severity] * counts[severity];
  for (const severity of SEVERITIES) {
    const cap = CAP[severity];
    if (cap !== undefined && counts[severity] > 0) score = Math.min(score, cap);
  }
  score = Math.max(0, Math.round(score));
  return { score, grade: gradeFor(score), counts };
}
