import { describe, expect, it } from "vitest";
import { isPrivateAddress, normalizeUrl, safeFetch } from "./safe-fetch";
import { ScanError } from "./types";

describe("isPrivateAddress", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254", // cloud metadata endpoint
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1", // hex form of ::ffff:127.0.0.1
    "not-an-ip",
  ])("blocks %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(["8.8.8.8", "76.76.21.21", "172.32.0.1", "2606:4700::1111", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe("normalizeUrl", () => {
  it("adds https:// when the scheme is missing and drops the hash", () => {
    expect(normalizeUrl("myapp.com/dashboard#top").toString()).toBe("https://myapp.com/dashboard");
  });

  it("keeps an explicit http:// scheme", () => {
    expect(normalizeUrl("http://myapp.com").protocol).toBe("http:");
  });

  const rejects = (input: string, code: string) => {
    try {
      normalizeUrl(input);
      throw new Error("expected normalizeUrl to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(ScanError);
      expect((err as ScanError).code).toBe(code);
    }
  };

  it("rejects empty input and non-web schemes", () => {
    rejects("", "invalid_url");
    rejects("ftp://myapp.com", "invalid_url");
    rejects("javascript:alert(1)", "invalid_url");
    rejects("file:///etc/passwd", "invalid_url");
  });

  it("rejects credentials in the URL", () => {
    rejects("https://user:pass@myapp.com", "invalid_url");
  });

  it("rejects private hosts and unusual ports", () => {
    rejects("http://127.0.0.1", "blocked_host");
    rejects("http://[::1]/", "blocked_host");
    rejects("http://169.254.169.254/latest/meta-data", "blocked_host");
    rejects("http://localhost:3000", "blocked_host");
    rejects("http://db.internal", "blocked_host");
    rejects("http://intranet", "blocked_host");
    rejects("https://myapp.com:22", "blocked_host");
  });

  it("allows private hosts when explicitly enabled for local development", () => {
    expect(normalizeUrl("http://localhost:3000", { allowPrivate: true }).host).toBe("localhost:3000");
  });
});

describe("safeFetch", () => {
  it("refuses a hostname that resolves to a private address", async () => {
    // localhost.  (trailing dot) passes the name check but resolves to 127.0.0.1,
    // so this proves the DNS-level guard works.
    await expect(safeFetch("http://localhost./", { timeoutMs: 3_000 })).rejects.toMatchObject({
      code: "blocked_host",
    });
  });
});
