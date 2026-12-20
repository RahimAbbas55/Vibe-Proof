import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { allowPrivateTargets } from "@/lib/env";
import { runScan, ScanError } from "@/lib/scanner";
import { normalizeUrl } from "@/lib/scanner/safe-fetch";
import { getViewer } from "@/lib/entitlements";
import { countRecentScans, hashIp, saveScan } from "@/lib/scans";

/** A scan fetches up to 60 scripts within a 25 s budget; leave headroom. */
export const maxDuration = 60;

/** Scans per hour. Free is counted per IP; Pro per account, with a fair-use cap so one account can't hammer sites. The demo doesn't count. */
const FREE_HOURLY_LIMIT = 10;
const PRO_HOURLY_LIMIT = 100;

const Body = z.union([
  z.object({ demo: z.literal(true) }),
  z.object({ url: z.string().trim().min(1, "Enter the URL of your app.").max(2048, "That URL is too long.") }),
]);

function clientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim() || null;
  return request.headers.get("x-real-ip");
}

function error(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/**
 * POST /api/scan  { url } or { demo: true }
 * Runs a scan, saves it and returns its id. The report is read from /scan/[id].
 */
export async function POST(request: NextRequest) {
  let body: z.infer<typeof Body>;
  try {
    const parsed = Body.safeParse(await request.json());
    if (!parsed.success) {
      return error(400, "invalid_url", parsed.error.issues[0]?.message ?? "Enter the URL of your app.");
    }
    body = parsed.data;
  } catch {
    return error(400, "bad_request", "Send JSON like { \"url\": \"https://myapp.com\" }.");
  }

  const isDemo = "demo" in body;
  const target = "url" in body ? body.url : new URL("/demo/leaky-app", request.nextUrl.origin).toString();

  // Reject bad URLs before touching the database.
  try {
    normalizeUrl(target, { allowPrivate: allowPrivateTargets || isDemo });
  } catch (err) {
    if (err instanceof ScanError) return error(422, err.code, err.message);
    throw err;
  }

  try {
    const ip = clientIp(request);
    const ipHash = ip ? hashIp(ip) : null;

    const viewer = await getViewer();

    if (!isDemo && viewer?.isPro) {
      if ((await countRecentScans({ userId: viewer.userId }, 60)) >= PRO_HOURLY_LIMIT) {
        return error(
          429,
          "rate_limited",
          `You've run ${PRO_HOURLY_LIMIT} scans in the last hour, the Pro fair-use limit. Try again in a little while.`,
        );
      }
    } else if (!isDemo && ipHash) {
      if ((await countRecentScans({ ipHash }, 60)) >= FREE_HOURLY_LIMIT) {
        return error(
          429,
          "rate_limited",
          `You've hit the free limit of ${FREE_HOURLY_LIMIT} scans an hour. Try again later, or go Pro for unlimited scans.`,
        );
      }
    }

    const result = await runScan(target, { allowPrivate: allowPrivateTargets });
    const id = await saveScan(result, { userId: viewer?.userId ?? null, ipHash, isDemo });
    return NextResponse.json({ id, score: result.score, grade: result.grade });
  } catch (err) {
    if (err instanceof ScanError) return error(422, err.code, err.message);
    console.error("scan failed", err);
    return error(500, "internal", "Something went wrong on our side. Please try again.");
  }
}
