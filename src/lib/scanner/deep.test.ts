import { describe, expect, it } from "vitest";
import {
  classifyProbe,
  findSupabaseConfig,
  findTableNamesInCode,
  parseOpenApiTables,
  parseRowCount,
  tableFindings,
} from "./deep";
import { getFix } from "./fixes";
import type { SourceFile } from "./types";

const REF = "abcdefghijklmnopqrst";
const OTHER_REF = "zyxwvutsrqponmlkjihg";

function fakeJwt(payload: Record<string, unknown>): string {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${enc({ alg: "HS256", typ: "JWT" })}.${enc(payload)}.${"s1gnatureS1gnature"}`;
}

const js = (content: string): SourceFile[] => [{ url: "https://app.test/assets/index.js", kind: "script", content }];
const ok = (body: unknown, contentRange?: string) => ({
  status: 200,
  headers: (contentRange ? { "content-range": contentRange } : {}) as Record<string, string>,
  body: JSON.stringify(body),
});

describe("findSupabaseConfig", () => {
  it("pairs the project URL with its anon key", () => {
    const anon = fakeJwt({ iss: "supabase", ref: REF, role: "anon" });
    const config = findSupabaseConfig(js(`createClient("https://${REF}.supabase.co", "${anon}")`));
    expect(config).toEqual({ ref: REF, url: `https://${REF}.supabase.co`, key: anon, keyType: "anon_jwt" });
  });

  it("uses the project the anon key names when several are referenced", () => {
    const anon = fakeJwt({ ref: OTHER_REF, role: "anon" });
    const code = `a="https://${REF}.supabase.co"; b="https://${OTHER_REF}.supabase.co"; k="${anon}"`;
    expect(findSupabaseConfig(js(code))?.ref).toBe(OTHER_REF);
  });

  it("never picks up a service_role key as the public key", () => {
    const service = fakeJwt({ ref: REF, role: "service_role" });
    const config = findSupabaseConfig(js(`u="https://${REF}.supabase.co"; k="${service}"`));
    expect(config?.key).toBe("");
  });

  it("accepts the new publishable keys", () => {
    const key = ["sb", "publishable", "AbCdEfGhIjKlMnOpQrStUvWx"].join("_");
    expect(findSupabaseConfig(js(`u="https://${REF}.supabase.co"; k="${key}"`))?.keyType).toBe("publishable");
  });

  it("returns null without a Supabase project", () => {
    expect(findSupabaseConfig(js("fetch('/api/tasks')"))).toBeNull();
  });
});

describe("findTableNamesInCode", () => {
  it("finds supabase.from() tables and skips storage buckets", () => {
    const code = `
      supabase.from("tasks").select("*");
      db.from('profiles').select();
      supabase.from(\`plans\`);
      supabase.storage.from("avatars").upload(f);
      supabase.from(tableName);
    `;
    expect(findTableNamesInCode(js(code)).sort()).toEqual(["plans", "profiles", "tasks"]);
  });
});

describe("parseOpenApiTables", () => {
  it("lists tables and skips the root and RPC paths", () => {
    const spec = JSON.stringify({ paths: { "/": {}, "/tasks": {}, "/rpc/do_thing": {}, "/profiles": {} } });
    expect(parseOpenApiTables(spec)).toEqual(["tasks", "profiles"]);
  });

  it("returns nothing for a non-JSON answer", () => {
    expect(parseOpenApiTables("<html>")).toEqual([]);
  });
});

describe("parseRowCount", () => {
  it("reads the total from Content-Range", () => {
    expect(parseRowCount("0-0/1243")).toBe(1243);
    expect(parseRowCount("*/0")).toBe(0);
    expect(parseRowCount("0-0/*")).toBeNull();
    expect(parseRowCount(undefined)).toBeNull();
  });
});

describe("classifyProbe", () => {
  it("flags a readable table and keeps only column names", () => {
    const result = classifyProbe("profiles", ok([{ id: 1, email: "a@b.test", full_name: "A" }], "0-0/50"));
    expect(result).toEqual({
      name: "profiles",
      access: "readable",
      rowCount: 50,
      columns: ["id", "email", "full_name"],
      sensitiveColumns: ["email", "full_name"],
    });
    expect(JSON.stringify(result)).not.toContain("a@b.test");
  });

  it("treats an empty answer as protected by RLS", () => {
    expect(classifyProbe("invoices", ok([], "*/0")).access).toBe("no_rows_visible");
  });

  it("recognises permission denied and missing tables", () => {
    expect(classifyProbe("t", { status: 401, headers: {}, body: '{"code":"42501"}' }).access).toBe("protected");
    expect(classifyProbe("t", { status: 400, headers: {}, body: '{"code":"42501"}' }).access).toBe("protected");
    expect(classifyProbe("t", { status: 404, headers: {}, body: '{"code":"PGRST205"}' }).access).toBe("not_found");
    expect(classifyProbe("t", { status: 500, headers: {}, body: "oops" }).access).toBe("error");
  });
});

describe("tableFindings", () => {
  it("is critical for personal data and medium otherwise, with a table-specific fix", () => {
    const findings = tableFindings(
      [
        { name: "profiles", access: "readable", rowCount: 10, columns: ["id", "email"], sensitiveColumns: ["email"] },
        { name: "plans", access: "readable", rowCount: 3, columns: ["id", "name"], sensitiveColumns: [] },
        { name: "invoices", access: "no_rows_visible", rowCount: 0, columns: [], sensitiveColumns: [] },
      ],
      { url: `https://${REF}.supabase.co` },
    );
    expect(findings.map((f) => [f.title, f.severity])).toEqual([
      ['Anyone can read the "profiles" table', "critical"],
      ['Anyone can read the "plans" table', "medium"],
    ]);
    const fix = getFix(findings[0]);
    expect(fix.steps.join("\n")).toContain("alter table public.profiles enable row level security;");
  });
});
