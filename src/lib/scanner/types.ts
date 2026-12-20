export type Severity = "critical" | "high" | "medium" | "low" | "info";

/** Ordered from most to least severe. */
export const SEVERITIES: readonly Severity[] = ["critical", "high", "medium", "low", "info"];

export type FindingCategory =
  | "secrets"
  | "headers"
  | "cookies"
  | "transport"
  | "exposure"
  | "platform"
  | "database";

export interface Finding {
  /** Unique within one scan, e.g. "secret.stripe_live_secret:0". */
  id: string;
  /** Stable rule identifier, used to look up the fix guide. */
  ruleId: string;
  title: string;
  severity: Severity;
  category: FindingCategory;
  /** Plain-English explanation of the risk. */
  description: string;
  /** Masked proof, e.g. "sk_live_51H…9xQz". Never the full secret. */
  evidence?: string;
  /** URLs of the files where the issue was found. */
  locations: string[];
}

/** A finding before the orchestrator assigns its unique id. */
export type RawFinding = Omit<Finding, "id">;

export interface SourceFile {
  url: string;
  kind: "html" | "inline-script" | "script";
  content: string;
}

export interface FetchedResource {
  requestedUrl: string;
  /** URL after redirects. */
  url: string;
  status: number;
  /** Lower-cased header names. */
  headers: Record<string, string>;
  setCookies: string[];
  body: string;
  bytes: number;
  truncated: boolean;
  /** Every URL visited before the final one. */
  redirects: string[];
}

export type SeverityCounts = Record<Severity, number>;

export type Grade = "A" | "B" | "C" | "D" | "F";

export interface ScanResult {
  requestedUrl: string;
  finalUrl: string;
  hostname: string;
  pageTitle: string | null;
  scannedAt: string;
  durationMs: number;
  score: number;
  grade: Grade;
  counts: SeverityCounts;
  findings: Finding[];
  /** Detected technologies, e.g. ["Next.js", "Supabase", "Vercel"]. */
  stack: string[];
  stats: {
    scriptsScanned: number;
    bytesScanned: number;
    /** True if some files were skipped or cut off by the scan limits. */
    truncated: boolean;
  };
}

export type ScanErrorCode =
  | "invalid_url"
  | "blocked_host"
  | "unreachable"
  | "timeout"
  | "not_html"
  | "http_error";

/** An expected failure with a message that is safe to show the user. */
export class ScanError extends Error {
  readonly code: ScanErrorCode;

  constructor(code: ScanErrorCode, message: string) {
    super(message);
    this.name = "ScanError";
    this.code = code;
  }
}
