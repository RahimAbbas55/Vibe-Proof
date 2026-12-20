import { collectSources } from "./index";
import { decodeJwtPayload } from "./detectors/secrets";
import { safeFetch } from "./safe-fetch";
import { SEVERITIES, type Finding, type RawFinding, type SourceFile } from "./types";

/**
 * Deep database check, for sites whose owner has verified them.
 *
 * Finds the Supabase project and public key the site's own JavaScript uses,
 * works out its tables, and tries to read one row from each as an anonymous
 * visitor would. Read-only: nothing is ever written. Only table names, row
 * counts and column names are kept, never row values.
 */

export interface SupabaseConfig {
  ref: string;
  /** https://<ref>.supabase.co */
  url: string;
  key: string;
  keyType: "anon_jwt" | "publishable";
}

export type TableAccess = "readable" | "no_rows_visible" | "protected" | "not_found" | "error";

export interface TableResult {
  name: string;
  access: TableAccess;
  /** Rows the public key can read, when Supabase reports it. */
  rowCount: number | null;
  columns: string[];
  sensitiveColumns: string[];
}

export type DeepCheckStatus = "ok" | "no_supabase" | "no_key" | "no_tables";

export interface DeepCheckResult {
  checkedAt: string;
  durationMs: number;
  status: DeepCheckStatus;
  supabaseRef: string | null;
  keyType: SupabaseConfig["keyType"] | null;
  /** True when Supabase listed the tables itself (its API schema is public). */
  schemaPublic: boolean;
  tables: TableResult[];
  findings: Finding[];
}

const LIMITS = { maxTables: 30, concurrency: 5, timeoutMs: 6_000, probeBytes: 32 * 1024, schemaBytes: 1024 * 1024 };

const SUPABASE_URL = /https:\/\/([a-z0-9]{20})\.supabase\.co/g;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;
const PUBLISHABLE = /\bsb_publishable_[A-Za-z0-9_-]{20,}/g;
const TABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
/** supabase.from("tasks") / .from('tasks') / .from(`tasks`). */
const FROM_CALL = /\.from\(\s*["'`]([A-Za-z_][A-Za-z0-9_]{0,62})["'`]\s*\)/g;

const SENSITIVE_COLUMN =
  /e_?mail|phone|password|passwd|pass_hash|token|secret|api_?key|address|street|postcode|zip|ssn|national_id|passport|birth|dob|salary|iban|card|stripe|customer_id|ip_?addr|full_?name|first_?name|last_?name|lat(itude)?$|lng$|lon(gitude)?$/i;

/** The Supabase project and public key the site's own code uses. */
export function findSupabaseConfig(files: SourceFile[]): SupabaseConfig | null {
  const all = files.map((f) => f.content).join("\n");
  const refs = [...new Set([...all.matchAll(SUPABASE_URL)].map((m) => m[1]))];
  if (refs.length === 0) return null;

  // A legacy anon JWT names its project, so prefer one that matches a referenced project.
  for (const match of all.matchAll(JWT)) {
    const payload = decodeJwtPayload(match[0]);
    if (payload?.role !== "anon") continue;
    const ref = typeof payload.ref === "string" && refs.includes(payload.ref) ? payload.ref : refs[0];
    return { ref, url: `https://${ref}.supabase.co`, key: match[0], keyType: "anon_jwt" };
  }
  const publishable = all.match(PUBLISHABLE)?.[0];
  if (publishable) {
    return { ref: refs[0], url: `https://${refs[0]}.supabase.co`, key: publishable, keyType: "publishable" };
  }
  return { ref: refs[0], url: `https://${refs[0]}.supabase.co`, key: "", keyType: "anon_jwt" };
}

/** Table names the code queries with supabase.from("…"), skipping storage buckets. */
export function findTableNamesInCode(files: SourceFile[]): string[] {
  const names = new Set<string>();
  for (const file of files) {
    for (const match of file.content.matchAll(FROM_CALL)) {
      const before = file.content.slice(Math.max(0, (match.index ?? 0) - 12), match.index);
      if (/storage\s*$/.test(before)) continue; // supabase.storage.from("avatars") is a bucket
      names.add(match[1]);
    }
  }
  return [...names];
}

/** Table names from PostgREST's OpenAPI schema (paths like "/tasks"). */
export function parseOpenApiTables(body: string): string[] {
  try {
    const spec = JSON.parse(body) as { paths?: Record<string, unknown> };
    return Object.keys(spec.paths ?? {})
      .map((path) => path.replace(/^\//, ""))
      .filter((name) => TABLE_NAME.test(name));
  } catch {
    return [];
  }
}

/** Row count from a PostgREST Content-Range header like "0-0/1243" or "*\/0". */
export function parseRowCount(contentRange: string | undefined): number | null {
  const total = contentRange?.split("/")[1];
  if (!total || total === "*") return null;
  const n = Number(total);
  return Number.isFinite(n) ? n : null;
}

/** Interprets the answer to "select one row as an anonymous visitor". */
export function classifyProbe(
  name: string,
  res: { status: number; headers: Record<string, string>; body: string },
): TableResult {
  const base: TableResult = { name, access: "error", rowCount: null, columns: [], sensitiveColumns: [] };
  if (res.status === 401 || res.status === 403) return { ...base, access: "protected" };
  if (res.status === 404) return { ...base, access: "not_found" };
  if (res.status >= 400) {
    // PostgREST: 42501 = permission denied, PGRST205/42P01 = no such table.
    if (/"code"\s*:\s*"42501"/.test(res.body)) return { ...base, access: "protected" };
    if (/"code"\s*:\s*"(PGRST205|42P01)"/.test(res.body)) return { ...base, access: "not_found" };
    return base;
  }
  if (res.status < 200 || res.status >= 300) return base;

  let rows: unknown;
  try {
    rows = JSON.parse(res.body);
  } catch {
    return base;
  }
  if (!Array.isArray(rows)) return base;
  const rowCount = parseRowCount(res.headers["content-range"]);
  if (rows.length === 0) return { ...base, access: "no_rows_visible", rowCount: rowCount ?? 0 };

  // Only the column names are kept. The row itself is dropped here.
  const first = rows[0];
  const columns = first && typeof first === "object" ? Object.keys(first).slice(0, 40) : [];
  return {
    name,
    access: "readable",
    rowCount: rowCount ?? rows.length,
    columns,
    sensitiveColumns: columns.filter((c) => SENSITIVE_COLUMN.test(c)),
  };
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString("en")} ${word}${n === 1 ? "" : "s"}`;
}

/** One finding per table anyone can read. */
export function tableFindings(tables: TableResult[], config: Pick<SupabaseConfig, "url">): RawFinding[] {
  return tables
    .filter((t) => t.access === "readable")
    .map((t) => {
      const sensitive = t.sensitiveColumns.length > 0;
      const rows = t.rowCount === null ? "Rows" : plural(t.rowCount, "row");
      return {
        ruleId: "database.table_readable",
        title: `Anyone can read the "${t.name}" table`,
        severity: sensitive ? "critical" : "medium",
        category: "database",
        description: sensitive
          ? `Using only the public key in your JavaScript, anyone can download this table, including personal or secret columns (${t.sensitiveColumns.slice(0, 4).join(", ")}). Row Level Security is off, or a policy lets everyone read it.`
          : "Using only the public key in your JavaScript, anyone can download this table. If it's meant to be public (a list of plans or blog posts, say), that's fine; otherwise Row Level Security is off or a policy is too broad.",
        evidence: `${rows} readable with the public key · columns: ${t.columns.slice(0, 12).join(", ")}${t.columns.length > 12 ? ", …" : ""}`,
        locations: [`${config.url}/rest/v1/${t.name}`],
      } satisfies RawFinding;
    });
}

async function pool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await worker(items[next++]);
    }),
  );
}

export interface DeepCheckOptions {
  allowPrivate?: boolean;
  /**
   * Send the API calls here instead of https://<ref>.supabase.co. Only for the
   * built-in demo app, whose Supabase project is fake.
   */
  apiBaseOverride?: string;
}

/** Runs the deep check on a verified site. Throws ScanError if the site itself can't be fetched. */
export async function runDeepCheck(siteUrl: string, options: DeepCheckOptions = {}): Promise<DeepCheckResult> {
  const startedAt = Date.now();
  const { allowPrivate = false } = options;
  const sources = await collectSources(siteUrl, { allowPrivate });
  const config = findSupabaseConfig(sources.files);

  const result = (partial: Partial<DeepCheckResult> & Pick<DeepCheckResult, "status">): DeepCheckResult => ({
    checkedAt: new Date(startedAt).toISOString(),
    durationMs: Date.now() - startedAt,
    supabaseRef: config?.ref ?? null,
    keyType: config?.key ? config.keyType : null,
    schemaPublic: false,
    tables: [],
    findings: [],
    ...partial,
  });

  if (!config) return result({ status: "no_supabase" });
  if (!config.key) return result({ status: "no_key" });

  const apiBase = options.apiBaseOverride ?? config.url;
  // The demo's fake API runs on this app itself, so it needs the dev-only private-address allowance.
  const apiPrivate = options.apiBaseOverride ? allowPrivate : false;
  const headers: Record<string, string> = { apikey: config.key, accept: "application/json" };
  if (config.keyType === "anon_jwt") headers.authorization = `Bearer ${config.key}`;

  // 1. Which tables? Supabase's schema listing if it's public, plus whatever the code queries.
  let schemaTables: string[] = [];
  try {
    const fetchSchema = (url: string) =>
      safeFetch(url, {
        allowPrivate: apiPrivate,
        maxRedirects: 0,
        maxBytes: LIMITS.schemaBytes,
        timeoutMs: LIMITS.timeoutMs,
        headers: { ...headers, accept: "application/openapi+json, application/json" },
      });
    const schemaUrl = `${apiBase}/rest/v1/`;
    let schema = await fetchSchema(schemaUrl);
    // Follow one redirect (e.g. a trailing-slash rewrite), but only on the same host, so the key stays there.
    const location = schema.headers["location"];
    if (schema.status >= 300 && schema.status < 400 && location) {
      const next = new URL(location, schemaUrl);
      if (next.host === new URL(schemaUrl).host) schema = await fetchSchema(next.toString());
    }
    if (schema.status === 200) schemaTables = parseOpenApiTables(schema.body);
  } catch {
    // Fall back to the tables named in the code.
  }
  const names = [...new Set([...schemaTables, ...findTableNamesInCode(sources.files)])].slice(0, LIMITS.maxTables);
  if (names.length === 0) return result({ status: "no_tables", schemaPublic: schemaTables.length > 0 });

  // 2. Try to read one row of each, as an anonymous visitor.
  const tables: TableResult[] = [];
  await pool(names, LIMITS.concurrency, async (name) => {
    try {
      const res = await safeFetch(`${apiBase}/rest/v1/${encodeURIComponent(name)}?select=*&limit=1`, {
        allowPrivate: apiPrivate,
        maxRedirects: 0,
        maxBytes: LIMITS.probeBytes,
        timeoutMs: LIMITS.timeoutMs,
        headers: { ...headers, prefer: "count=exact" },
      });
      tables.push(classifyProbe(name, res));
    } catch {
      tables.push({ name, access: "error", rowCount: null, columns: [], sensitiveColumns: [] });
    }
  });

  const visible = tables.filter((t) => t.access !== "not_found");
  const accessOrder: TableAccess[] = ["readable", "no_rows_visible", "error", "protected", "not_found"];
  visible.sort((a, b) => accessOrder.indexOf(a.access) - accessOrder.indexOf(b.access) || a.name.localeCompare(b.name));

  const raw = tableFindings(visible, { url: config.url });
  if (schemaTables.length > 0) {
    raw.push({
      ruleId: "database.schema_public",
      title: "Your database schema is public",
      severity: "low",
      category: "database",
      description:
        "Anyone with your public key can list every table and column your API exposes. It's Supabase's default, but it hands an attacker a map of your data.",
      evidence: `${plural(schemaTables.length, "table")} listed by ${config.url}/rest/v1/`,
      locations: [`${config.url}/rest/v1/`],
    });
  }
  const findings: Finding[] = raw
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
    .map((f, i) => ({ ...f, id: `${f.ruleId}:${i}` }));

  return result({
    status: visible.length === 0 ? "no_tables" : "ok",
    schemaPublic: schemaTables.length > 0,
    tables: visible,
    findings,
  });
}
