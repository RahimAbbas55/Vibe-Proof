import "server-only";
import { createHash } from "node:crypto";

/**
 * Fake credentials for the built-in vulnerable demo app ("TaskPilot").
 * They are derived at runtime from a per-deployment seed, so no real-looking
 * secret is ever committed to the repo, the page and its bundle agree with
 * each other, and none of them work anywhere.
 */

const SEED = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "vibeproof-local-demo";

/** Deterministic pseudo-random bytes for a label. */
function bytesFor(label: string, length: number): Buffer {
  const chunks: Buffer[] = [];
  for (let i = 0; Buffer.concat(chunks).length < length; i++) {
    chunks.push(createHash("sha256").update(`${SEED}:${label}:${i}`).digest());
  }
  return Buffer.concat(chunks).subarray(0, length);
}

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LOWER_ALNUM = "0123456789abcdefghijklmnopqrstuvwxyz";

function randomString(label: string, length: number, alphabet = BASE62): string {
  const bytes = bytesFor(label, length);
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

export interface DemoKeys {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  stripeSecretKey: string;
  openaiKey: string;
  sessionId: string;
}

export function generateDemoKeys(): DemoKeys {
  const ref = randomString("ref", 20, LOWER_ALNUM);
  const iat = 1735689600; // fixed so the keys are stable
  const jwt = (role: string) =>
    `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({
      iss: "supabase",
      ref,
      role,
      iat,
      exp: iat + 10 * 365 * 24 * 3600,
    })}.${bytesFor(`sig-${role}`, 32).toString("base64url")}`;

  return {
    supabaseUrl: `https://${ref}.supabase.co`,
    supabaseAnonKey: jwt("anon"),
    supabaseServiceRoleKey: jwt("service_role"),
    stripeSecretKey: ["sk", "live", randomString("stripe", 99)].join("_"),
    openaiKey: `sk-proj-${randomString("openai", 48)}`,
    sessionId: randomString("session", 32),
  };
}
