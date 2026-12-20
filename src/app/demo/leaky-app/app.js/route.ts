import { connection } from "next/server";
import { generateDemoKeys } from "@/lib/demo";

/**
 * GET /demo/leaky-app/app.js
 *
 * The demo app's "client bundle", with server secrets baked in the way they
 * end up when a VITE_ or NEXT_PUBLIC_ prefix is put on the wrong variable.
 * Every key is fake and generated per request.
 */
export async function GET() {
  await connection();
  const keys = generateDemoKeys();

  const js = `// TaskPilot client bundle (Vibeproof demo). All keys are fake.
const env = {
  VITE_SUPABASE_URL: "${keys.supabaseUrl}",
  VITE_SUPABASE_SERVICE_ROLE_KEY: "${keys.supabaseServiceRoleKey}",
  VITE_STRIPE_SECRET_KEY: "${keys.stripeSecretKey}",
  VITE_OPENAI_API_KEY: "${keys.openaiKey}",
};

const supabase = window.supabase.createClient(env.VITE_SUPABASE_URL, window.__TASKPILOT_CONFIG__.supabaseAnonKey);

export async function loadTasks() {
  const { data } = await supabase.from("tasks").select("*").order("due_date");
  return data;
}

export async function loadProfile(id) {
  const { data } = await supabase.from("profiles").select("*").eq("id", id).single();
  return data;
}

export function avatarUrl(path) {
  return supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
}

export async function suggestTasks(notes) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.VITE_OPENAI_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "user", content: notes }] }),
  });
  return res.json();
}

export async function upgradeToPro(customerId) {
  return fetch("https://api.stripe.com/v1/subscriptions", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.VITE_STRIPE_SECRET_KEY },
    body: new URLSearchParams({ customer: customerId }),
  });
}
`;

  return new Response(js, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}
