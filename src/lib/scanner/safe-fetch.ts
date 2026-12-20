import { lookup as dnsLookup, type LookupAddress, type LookupAllOptions } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, fetch, type Dispatcher } from "undici";
import { ScanError, type FetchedResource } from "./types";

/**
 * Guarded HTTP client for fetching user-supplied URLs (SSRF protection).
 *
 * - Only http/https, no credentials in the URL.
 * - Private, loopback, link-local and other reserved addresses are refused,
 *   both for IP literals and for every DNS answer. The check runs inside the
 *   connection's DNS lookup, so a redirect or DNS rebinding can't sneak past it.
 * - Redirects are followed manually and re-validated on every hop.
 * - Response bodies are capped and requests time out.
 */

const USER_AGENT = "VibeproofScanner/1.0 (+security scan requested by the site owner)";

const blockList = new BlockList();

const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata 169.254.169.254
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
];

const BLOCKED_V6: Array<[string, number]> = [
  ["::", 128], // unspecified
  ["::1", 128], // loopback
  ["64:ff9b::", 96], // NAT64
  ["100::", 64], // discard
  ["2001:db8::", 32], // documentation
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
];

for (const [net, prefix] of BLOCKED_V4) blockList.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of BLOCKED_V6) blockList.addSubnet(net, prefix, "ipv6");

/** Extracts the IPv4 address from an IPv4-mapped IPv6 address like ::ffff:10.0.0.1 or ::ffff:a00:1. */
function mappedIPv4(ip: string): string | null {
  const match = ip.toLowerCase().match(/^::ffff:(?:0:)?(.+)$/);
  if (!match) return null;
  const rest = match[1];
  if (isIP(rest) === 4) return rest;
  const hex = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!hex) return null;
  const hi = parseInt(hex[1], 16);
  const lo = parseInt(hex[2], 16);
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

/** True if the address must not be contacted. Anything that isn't a valid IP counts as blocked. */
export function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 0) return true;
  if (version === 6) {
    const v4 = mappedIPv4(ip);
    if (v4) return blockList.check(v4, "ipv4");
    return blockList.check(ip, "ipv6");
  }
  return blockList.check(ip, "ipv4");
}

const BLOCKED_HOSTNAME = /(^|\.)(localhost|local|internal|localdomain|home\.arpa)$/i;
const ALLOWED_PUBLIC_PORTS = new Set(["", "80", "443", "8080", "8443"]);

export interface UrlOptions {
  /** Allow private/loopback hosts and any port. Only for local development. */
  allowPrivate?: boolean;
}

/**
 * Turns user input into a validated URL. Adds https:// when the scheme is missing.
 * Throws ScanError for anything we refuse to fetch.
 */
export function normalizeUrl(input: string, options: UrlOptions = {}): URL {
  const trimmed = input.trim();
  if (!trimmed) throw new ScanError("invalid_url", "Enter the URL of your app.");

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new ScanError("invalid_url", "That doesn't look like a valid URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ScanError("invalid_url", "Only http:// and https:// URLs can be scanned.");
  }
  if (url.username || url.password) {
    throw new ScanError("invalid_url", "Remove the username and password from the URL.");
  }
  if (!url.hostname) {
    throw new ScanError("invalid_url", "That doesn't look like a valid URL.");
  }

  url.hash = "";

  if (!options.allowPrivate) {
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) !== 0 && isPrivateAddress(host)) {
      throw new ScanError("blocked_host", "Private and internal addresses can't be scanned.");
    }
    if (BLOCKED_HOSTNAME.test(host) || (isIP(host) === 0 && !host.includes("."))) {
      throw new ScanError("blocked_host", "Enter a public URL, like https://myapp.com.");
    }
    if (!ALLOWED_PUBLIC_PORTS.has(url.port)) {
      throw new ScanError("blocked_host", "Only standard web ports (80, 443, 8080, 8443) can be scanned.");
    }
  }

  return url;
}

class BlockedAddressError extends Error {
  readonly code = "EBLOCKED";
}

/** DNS lookup that refuses to resolve to private addresses. */
function guardedLookup(
  hostname: string,
  options: LookupAllOptions | Record<string, unknown>,
  callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
): void {
  dnsLookup(hostname, { ...(options as object), all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    const list = addresses as LookupAddress[];
    if (list.length === 0 || list.some((a) => isPrivateAddress(a.address))) {
      return callback(new BlockedAddressError(`Blocked address for ${hostname}`), "");
    }
    if ((options as { all?: boolean }).all) return callback(null, list);
    callback(null, list[0].address, list[0].family);
  });
}

const guardedAgent = new Agent({
  connect: { lookup: guardedLookup as unknown as LookupFunction },
  connections: 16,
});
const openAgent = new Agent({ connections: 16 });

export interface SafeFetchOptions extends UrlOptions {
  /** Max bytes of body to read; the rest is discarded. Default 2 MB. */
  maxBytes?: number;
  /** Total time for the request including redirects. Default 10 s. */
  timeoutMs?: number;
  /** Default 5. Set to 0 to return the first response as-is. */
  maxRedirects?: number;
  /** Extra request headers. Only sent with maxRedirects 0, so they can't follow a redirect to another host. */
  headers?: Record<string, string>;
}

async function readBody(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<{ text: string; bytes: number; truncated: boolean }> {
  if (!body) return { text: "", bytes: 0, truncated: false };
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (bytes + value.byteLength > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - bytes));
      bytes = maxBytes;
      truncated = true;
      await reader.cancel().catch(() => undefined);
      break;
    }
    chunks.push(value);
    bytes += value.byteLength;
  }
  return { text: Buffer.concat(chunks).toString("utf8"), bytes, truncated };
}

function toScanError(err: unknown, url: string): ScanError {
  if (err instanceof ScanError) return err;
  const e = err as { name?: string; code?: string; cause?: { code?: string; name?: string } };
  const code = e.cause?.code ?? e.code;
  if (code === "EBLOCKED") {
    return new ScanError("blocked_host", "That address points to a private network and can't be scanned.");
  }
  if (e.name === "TimeoutError" || e.name === "AbortError" || e.cause?.name === "TimeoutError") {
    return new ScanError("timeout", `${new URL(url).hostname} took too long to respond.`);
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return new ScanError("unreachable", `We couldn't find ${new URL(url).hostname}. Check the spelling.`);
  }
  return new ScanError("unreachable", `We couldn't connect to ${new URL(url).hostname}.`);
}

/** Fetches a URL with SSRF protection, manual redirects, a body cap and a timeout. */
export async function safeFetch(input: string | URL, options: SafeFetchOptions = {}): Promise<FetchedResource> {
  const { maxBytes = 2 * 1024 * 1024, timeoutMs = 10_000, maxRedirects = 5, allowPrivate = false } = options;
  if (options.headers && maxRedirects > 0) {
    throw new Error("safeFetch: custom headers require maxRedirects: 0");
  }
  const dispatcher: Dispatcher = allowPrivate ? openAgent : guardedAgent;
  const signal = AbortSignal.timeout(timeoutMs);

  const requestedUrl = normalizeUrl(String(input), { allowPrivate }).toString();
  let current = requestedUrl;
  const redirects: string[] = [];

  try {
    for (let hop = 0; ; hop++) {
      const res = await fetch(current, {
        dispatcher,
        signal,
        redirect: "manual",
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/javascript,*/*;q=0.8",
          ...options.headers,
        },
      });

      const location = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && location && maxRedirects > 0) {
        await res.body?.cancel().catch(() => undefined);
        if (hop >= maxRedirects) {
          throw new ScanError("http_error", "The site redirected too many times.");
        }
        redirects.push(current);
        current = normalizeUrl(new URL(location, current).toString(), { allowPrivate }).toString();
        continue;
      }

      const headers: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      const setCookies = res.headers.getSetCookie();
      const { text, bytes, truncated } = await readBody(
        res.body as ReadableStream<Uint8Array> | null,
        maxBytes,
      );

      return {
        requestedUrl,
        url: current,
        status: res.status,
        headers,
        setCookies,
        body: text,
        bytes,
        truncated,
        redirects,
      };
    }
  } catch (err) {
    throw toScanError(err, current);
  }
}
