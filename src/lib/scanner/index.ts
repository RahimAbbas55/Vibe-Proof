import * as cheerio from "cheerio";
import { detectCookieIssues } from "./detectors/cookies";
import { detectHeaderIssues } from "./detectors/headers";
import { detectPlatform } from "./detectors/platform";
import { detectSecrets } from "./detectors/secrets";
import { normalizeUrl, safeFetch } from "./safe-fetch";
import { computeScore } from "./score";
import {
  SEVERITIES,
  ScanError,
  type FetchedResource,
  type Finding,
  type RawFinding,
  type ScanResult,
  type SourceFile,
} from "./types";

export { ScanError } from "./types";
export type { Finding, ScanResult, Severity } from "./types";

export interface ScanOptions {
  /** Allow private/loopback hosts. Only for local development. */
  allowPrivate?: boolean;
  /** Called as each stage starts, for progress UIs. */
  onProgress?: (stage: ScanStage) => void;
}

export type ScanStage = "fetching_page" | "scanning_scripts" | "checking_https" | "scoring";

const LIMITS = {
  /** Whole scan must finish within this, or we stop fetching more scripts. */
  deadlineMs: 25_000,
  pageBytes: 3 * 1024 * 1024,
  scriptBytes: 4 * 1024 * 1024,
  totalScriptBytes: 20 * 1024 * 1024,
  maxScripts: 60,
  concurrency: 6,
  scriptTimeoutMs: 8_000,
};

/** True if `host` is the same site as `base` (same host, or a subdomain of the same registrable-ish domain). */
function isSameSite(host: string, base: string): boolean {
  if (host === base) return true;
  const root = base.split(".").slice(-2).join(".");
  return host === root || host.endsWith(`.${root}`);
}

/** Script URLs referenced from the page: <script src>, module preloads and preloads of .js files. */
function collectScriptUrls($: cheerio.CheerioAPI, pageUrl: string): string[] {
  const urls: string[] = [];
  const push = (value: string | undefined) => {
    if (!value) return;
    try {
      urls.push(new URL(value, pageUrl).toString());
    } catch {
      // ignore malformed URLs
    }
  };
  $("script[src]").each((_, el) => push($(el).attr("src")));
  $('link[rel="modulepreload"][href]').each((_, el) => push($(el).attr("href")));
  $('link[rel="preload"][as="script"][href]').each((_, el) => push($(el).attr("href")));
  return urls;
}

/** More chunks referenced from inside a script (Next.js and Vite code-splitting). */
function collectChunkUrls(js: string, scriptUrl: string): string[] {
  const patterns = [
    /["'`](\/_next\/static\/[^"'`\s]+?\.js)["'`]/g,
    /["'`](\/assets\/[^"'`\s]+?\.js)["'`]/g,
    /["'`](\.\.?\/[A-Za-z0-9_\-./]+?\.js)["'`]/g,
  ];
  const urls: string[] = [];
  for (const pattern of patterns) {
    for (const match of js.matchAll(pattern)) {
      try {
        urls.push(new URL(match[1], scriptUrl).toString());
      } catch {
        // ignore
      }
    }
  }
  return urls;
}

/** Runs `worker` over `items` with at most `limit` in flight. */
async function pool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

const SOURCE_MAP_REF = /\/\/[#@]\s*sourceMappingURL=(?!data:)(\S+?\.map)\s*$/m;

/**
 * Scripts whose source map is actually downloadable. A sourceMappingURL comment alone
 * isn't proof: many hosts strip the .map files. Checks at most `limit` scripts.
 */
async function findPublicSourceMaps(files: SourceFile[], allowPrivate: boolean, limit = 3): Promise<string[]> {
  const candidates: Array<{ script: string; map: string }> = [];
  for (const file of files) {
    if (file.kind !== "script") continue;
    const ref = file.content.slice(-2000).match(SOURCE_MAP_REF)?.[1];
    if (!ref) continue;
    try {
      candidates.push({ script: file.url, map: new URL(ref, file.url).toString() });
    } catch {
      // ignore
    }
    if (candidates.length >= limit) break;
  }
  const results = await Promise.all(
    candidates.map(async ({ script, map }) => {
      try {
        const res = await safeFetch(map, { allowPrivate, maxBytes: 512, timeoutMs: 4_000, maxRedirects: 2 });
        return res.status === 200 && /"version"\s*:\s*3|"mappings"/.test(res.body) ? script : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter((s): s is string => s !== null);
}

/** Checks whether http://host redirects to https://. null if it can't be determined. */
async function checkHttpsRedirect(finalUrl: string, allowPrivate: boolean): Promise<boolean | null> {
  if (!finalUrl.startsWith("https://")) return null;
  const httpUrl = finalUrl.replace(/^https:/, "http:");
  try {
    const res = await safeFetch(httpUrl, { allowPrivate, maxRedirects: 0, maxBytes: 1024, timeoutMs: 5_000 });
    const location = res.headers["location"];
    if (res.status >= 300 && res.status < 400 && location) {
      return new URL(location, httpUrl).protocol === "https:";
    }
    return false;
  } catch {
    // Many hosts simply don't listen on port 80. That's not a vulnerability.
    return null;
  }
}

export interface CollectedSources {
  requestedUrl: string;
  page: FetchedResource;
  finalUrl: string;
  pageTitle: string | null;
  /** The page, its inline scripts and same-site JavaScript bundles. */
  files: SourceFile[];
  scriptsScanned: number;
  scriptBytes: number;
  truncated: boolean;
}

/**
 * Fetches a page and every same-site script it loads, following code-split chunks.
 * Throws ScanError (with a user-friendly message) for expected failures.
 */
export async function collectSources(
  input: string,
  options: {
    allowPrivate?: boolean;
    deadline?: number;
    /** Called once the page is in, before scripts are fetched. */
    onPageFetched?: (finalUrl: string) => void;
  } = {},
): Promise<CollectedSources> {
  const { allowPrivate = false, deadline = Date.now() + LIMITS.deadlineMs } = options;
  const requestedUrl = normalizeUrl(input, { allowPrivate }).toString();

  const page = await safeFetch(requestedUrl, { allowPrivate, maxBytes: LIMITS.pageBytes, timeoutMs: 12_000 });
  if (page.status === 401 || page.status === 403) {
    throw new ScanError(
      "http_error",
      `The site refused our scanner (HTTP ${page.status}). It may be behind a login or bot protection.`,
    );
  }
  if (page.status >= 400) {
    throw new ScanError("http_error", `The site answered with an error (HTTP ${page.status}). Check the URL is live.`);
  }
  const contentType = page.headers["content-type"] ?? "";
  if (!/html/i.test(contentType) && !/^\s*</.test(page.body)) {
    throw new ScanError("not_html", "That URL didn't return a web page. Enter the address of your app's homepage.");
  }

  const finalUrl = page.url;
  const finalHost = new URL(finalUrl).hostname;
  const $ = cheerio.load(page.body);
  const pageTitle = $("title").first().text().trim() || null;

  const files: SourceFile[] = [{ url: finalUrl, kind: "html", content: page.body }];
  $("script:not([src])").each((_, el) => {
    const content = $(el).html();
    if (content && content.trim()) files.push({ url: finalUrl, kind: "inline-script", content });
  });

  options.onPageFetched?.(finalUrl);
  const seen = new Set<string>();
  let queue = collectScriptUrls($, finalUrl);
  let scriptBytes = 0;
  let scriptsScanned = 0;
  let truncated = page.truncated;

  while (queue.length > 0) {
    const batch: string[] = [];
    for (const url of queue) {
      if (seen.has(url)) continue;
      seen.add(url);
      const host = new URL(url).hostname;
      if (!isSameSite(host, finalHost)) continue; // third-party scripts (analytics etc.) aren't the user's code
      if (scriptsScanned + batch.length >= LIMITS.maxScripts) {
        truncated = true;
        break;
      }
      batch.push(url);
    }
    queue = [];
    if (batch.length === 0) break;

    await pool(batch, LIMITS.concurrency, async (url) => {
      if (Date.now() > deadline || scriptBytes >= LIMITS.totalScriptBytes) {
        truncated = true;
        return;
      }
      try {
        const res = await safeFetch(url, {
          allowPrivate,
          maxBytes: LIMITS.scriptBytes,
          timeoutMs: Math.min(LIMITS.scriptTimeoutMs, Math.max(1_000, deadline - Date.now())),
        });
        if (res.status >= 400) return;
        scriptsScanned++;
        scriptBytes += res.bytes;
        if (res.truncated) truncated = true;
        files.push({ url: res.url, kind: "script", content: res.body });
        queue.push(...collectChunkUrls(res.body, res.url));
      } catch {
        // One script failing shouldn't fail the scan.
      }
    });
  }

  return { requestedUrl, page, finalUrl, pageTitle, files, scriptsScanned, scriptBytes, truncated };
}

/**
 * Scans a live web app: the page, its JavaScript bundles and its HTTP setup.
 * Throws ScanError (with a user-friendly message) for expected failures.
 */
export async function runScan(input: string, options: ScanOptions = {}): Promise<ScanResult> {
  const { allowPrivate = false, onProgress } = options;
  const startedAt = Date.now();
  const deadline = startedAt + LIMITS.deadlineMs;

  // 1. The page itself, then 2. its JavaScript bundles
  onProgress?.("fetching_page");
  let httpsCheck: Promise<boolean | null> = Promise.resolve(null);
  const sources = await collectSources(input, {
    allowPrivate,
    deadline,
    // Start the HTTPS check alongside the script downloads.
    onPageFetched: (url) => {
      onProgress?.("scanning_scripts");
      httpsCheck = checkHttpsRedirect(url, allowPrivate);
    },
  });
  const { requestedUrl, page, finalUrl, pageTitle, files, scriptsScanned, scriptBytes, truncated } = sources;
  const finalHost = new URL(finalUrl).hostname;
  const isHttps = finalUrl.startsWith("https://");

  // 3. Run every detector
  onProgress?.("checking_https");
  const [httpRedirectsToHttps, publicSourceMaps] = await Promise.all([
    httpsCheck,
    findPublicSourceMaps(files, allowPrivate),
  ]);

  onProgress?.("scoring");
  const platform = detectPlatform({ finalUrl, headers: page.headers, files, httpRedirectsToHttps, publicSourceMaps });
  const raw: RawFinding[] = [
    ...detectSecrets(files),
    ...detectHeaderIssues(page.headers, { url: finalUrl, isHttps }),
    ...detectCookieIssues(page.setCookies, { url: finalUrl, isHttps }),
    ...platform.findings,
  ];

  // Most severe first; give each finding a unique id.
  const order = (f: RawFinding) => SEVERITIES.indexOf(f.severity);
  const counters = new Map<string, number>();
  const findings: Finding[] = raw
    .sort((a, b) => order(a) - order(b))
    .map((f) => {
      const n = counters.get(f.ruleId) ?? 0;
      counters.set(f.ruleId, n + 1);
      return { ...f, id: `${f.ruleId}:${n}` };
    });

  const { score, grade, counts } = computeScore(findings);

  return {
    requestedUrl,
    finalUrl,
    hostname: finalHost,
    pageTitle,
    scannedAt: new Date(startedAt).toISOString(),
    durationMs: Date.now() - startedAt,
    score,
    grade,
    counts,
    findings,
    stack: platform.stack,
    stats: { scriptsScanned, bytesScanned: page.bytes + scriptBytes, truncated },
  };
}
