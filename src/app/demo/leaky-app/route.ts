import { connection } from "next/server";
import { generateDemoKeys } from "@/lib/demo";

/**
 * GET /demo/leaky-app
 *
 * "TaskPilot", a deliberately insecure sample app for the "Scan a sample app"
 * button, so a first-time visitor sees a real report in seconds without needing
 * an app of their own. Mimics common vibe-coding mistakes: secret keys in the
 * bundle, no security headers, a session cookie without flags.
 * Every key is fake and generated per request.
 */
export async function GET() {
  await connection(); // render per request, never at build time
  const keys = generateDemoKeys();

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex" />
  <title>TaskPilot · AI to-do lists (Vibeproof demo)</title>
  <!-- Built with lovable.dev -->
  <style>
    body { font-family: system-ui, sans-serif; max-width: 640px; margin: 64px auto; padding: 0 24px; color: #1f2937; }
    .note { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 12px 16px; font-size: 14px; }
  </style>
  <script>
    window.__TASKPILOT_CONFIG__ = {
      supabaseUrl: "${keys.supabaseUrl}",
      supabaseAnonKey: "${keys.supabaseAnonKey}"
    };
  </script>
  <script type="module" src="/demo/leaky-app/app.js"></script>
</head>
<body>
  <h1>TaskPilot</h1>
  <p>Turn messy notes into a prioritised to-do list with AI.</p>
  <p class="note">This is a deliberately insecure demo app used by Vibeproof's "Scan a sample app" button. Every key on this page is fake and changes on each visit.</p>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
      "x-powered-by": "Express",
      "set-cookie": `session_id=${keys.sessionId}; Path=/demo`,
    },
  });
}
