import { connection, type NextRequest } from "next/server";
import { generateDemoKeys } from "@/lib/demo";

/**
 * GET /demo/leaky-app/supabase/rest/v1/[table]
 *
 * A stand-in for the demo app's Supabase project (its project ref is fake), so
 * the deep database check can be shown on the sample app. Answers like
 * PostgREST would for a typical vibe-coded app: two tables with RLS off, one
 * with RLS on, one with grants revoked. All data is made up.
 */

type DemoTable =
  | { access: "open"; total: number; row: Record<string, unknown> }
  | { access: "rls"; total: number }
  | { access: "denied" };

const TABLES: Record<string, DemoTable> = {
  profiles: {
    access: "open",
    total: 1284,
    row: {
      id: "5f1c0d6e-0000-4000-8000-000000000001",
      email: "jane@taskpilot.example",
      full_name: "Jane Example",
      stripe_customer_id: "cus_demo0000000000",
      created_at: "2026-11-02T09:14:00Z",
    },
  },
  tasks: {
    access: "open",
    total: 9317,
    row: {
      id: 1,
      user_id: "5f1c0d6e-0000-4000-8000-000000000001",
      title: "Ship onboarding",
      notes: "Demo data",
      due_date: "2026-12-24",
      done: false,
    },
  },
  plans: { access: "open", total: 3, row: { id: 1, name: "Pro", price_cents: 900 } },
  invoices: { access: "rls", total: 0 },
  admin_notes: { access: "denied" },
};

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  await connection();
  const { path = [] } = await params;

  if (request.headers.get("apikey") !== generateDemoKeys().supabaseAnonKey) {
    return json({ message: "Invalid API key", hint: "Double check your Supabase `anon` or `service_role` API key." }, 401);
  }

  // Root: the OpenAPI schema, public by default on Supabase.
  if (path.length === 0) {
    return json({
      swagger: "2.0",
      info: { title: "TaskPilot (Vibeproof demo)", version: "demo" },
      paths: Object.fromEntries([["/", {}], ...Object.keys(TABLES).map((name) => [`/${name}`, {}])]),
    });
  }

  const table = TABLES[path[0]];
  if (!table || path.length > 1) {
    return json({ code: "PGRST205", message: `Could not find the table 'public.${path[0]}' in the schema cache` }, 404);
  }
  if (table.access === "denied") {
    return json({ code: "42501", message: `permission denied for table ${path[0]}` }, 401);
  }
  if (table.access === "rls") {
    return json([], 200, { "content-range": `*/${table.total}` });
  }
  return json([table.row], 200, { "content-range": `0-0/${table.total}` });
}
