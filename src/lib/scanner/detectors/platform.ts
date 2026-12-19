import type { RawFinding, SourceFile } from "../types";
import { decodeJwtPayload } from "./secrets";

export interface PlatformInput {
  finalUrl: string;
  headers: Record<string, string>;
  files: SourceFile[];
  /** null when the check couldn't run (e.g. the site was scanned over HTTP). */
  httpRedirectsToHttps: boolean | null;
  /** Script URLs whose .map file was confirmed downloadable. */
  publicSourceMaps: string[];
}

export interface PlatformResult {
  findings: RawFinding[];
  stack: string[];
}

const SUPABASE_URL = /https:\/\/([a-z0-9]{20})\.supabase\.co/g;
const JWT = /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g;

/** Detects the tech stack, HTTPS problems, public source maps and backend services worth a closer look. */
export function detectPlatform(input: PlatformInput): PlatformResult {
  const findings: RawFinding[] = [];
  const stack = new Set<string>();
  const { headers, files, finalUrl } = input;
  const all = files.map((f) => f.content).join("\n");
  const html = files.filter((f) => f.kind === "html").map((f) => f.content).join("\n");

  // --- Stack detection (shown to the user, and used to tailor fixes) ---
  if (all.includes("/_next/static/") || "x-nextjs-cache" in headers || "x-nextjs-prerender" in headers) {
    stack.add("Next.js");
  }
  if (/\/assets\/index-[A-Za-z0-9_-]+\.js/.test(html)) stack.add("Vite");
  if (/lovable\.(?:app|dev)|gpt-engineer|lovable-tagger/i.test(all)) stack.add("Lovable");
  if (/bolt\.new|stackblitz/i.test(html)) stack.add("Bolt");
  if (headers["x-vercel-id"] || headers["server"]?.toLowerCase() === "vercel") stack.add("Vercel");
  if (headers["x-nf-request-id"] || headers["server"]?.toLowerCase().includes("netlify")) stack.add("Netlify");
  if (headers["cf-ray"]) stack.add("Cloudflare");

  // --- Transport ---
  const isHttps = finalUrl.startsWith("https://");
  if (!isHttps) {
    findings.push({
      ruleId: "transport.no_https",
      title: "Site is served over plain HTTP",
      severity: "high",
      category: "transport",
      description:
        "Everything your users send, including passwords and session cookies, travels unencrypted and can be read or changed by anyone on the network.",
      locations: [finalUrl],
    });
  } else if (input.httpRedirectsToHttps === false) {
    findings.push({
      ruleId: "transport.no_https_redirect",
      title: "HTTP version doesn't redirect to HTTPS",
      severity: "medium",
      category: "transport",
      description:
        "Visitors who type your address without https:// stay on an unencrypted connection instead of being sent to the secure version.",
      locations: [finalUrl.replace(/^https:/, "http:")],
    });
  }

  // --- Public source maps ---
  const withMaps = input.publicSourceMaps;
  if (withMaps.length > 0) {
    findings.push({
      ruleId: "exposure.source_maps",
      title: "Source maps are public",
      severity: "low",
      category: "exposure",
      description:
        "Source maps let anyone rebuild your original source code, including comments, internal API routes and business logic, making other weaknesses much easier to find.",
      evidence: `Downloadable source map for ${withMaps.length === 1 ? "1 script" : `${withMaps.length} scripts`} (checked a sample)`,
      locations: withMaps,
    });
  }

  // --- Supabase ---
  const supabaseRefs = new Set([...all.matchAll(SUPABASE_URL)].map((m) => m[1]));
  if (supabaseRefs.size > 0) {
    stack.add("Supabase");
    const hasAnonKey = [...all.matchAll(JWT)].some((m) => decodeJwtPayload(m[0])?.role === "anon");
    const hasPublishable = /\bsb_publishable_[A-Za-z0-9_-]{20,}/.test(all);
    findings.push({
      ruleId: "platform.supabase_detected",
      title: "Supabase project found: check Row Level Security",
      severity: "info",
      category: "platform",
      description:
        "Your app talks to Supabase directly from the browser" +
        (hasAnonKey || hasPublishable ? " with a public (anon) key. That's normal, " : ". That's normal, ") +
        "but it means Row Level Security is the only thing protecting your data. Any table without RLS policies can be read or changed by anyone who copies the key.",
      evidence: [...supabaseRefs].map((ref) => `${ref}.supabase.co`).join(", "),
      locations: [finalUrl],
    });
  }

  // --- Firebase ---
  if (/firebaseapp\.com|firebaseio\.com|firestore\.googleapis\.com/.test(all)) {
    stack.add("Firebase");
    findings.push({
      ruleId: "platform.firebase_detected",
      title: "Firebase project found: check Security Rules",
      severity: "info",
      category: "platform",
      description:
        "Your app talks to Firebase from the browser. Firestore and Storage Security Rules are the only thing protecting your data; rules left in test mode let anyone read and write everything.",
      locations: [finalUrl],
    });
  }

  return { findings, stack: [...stack] };
}
