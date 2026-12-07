#!/usr/bin/env node
// After a deploy: check the live site answers and is connected to Supabase (not the demo).
// Usage: node scripts/smoke.mjs <site url> [fallback url]
// Tries the site URL first; if the custom domain isn't set up yet, falls back to the workers.dev address.
// Retries for up to SMOKE_WAIT_SECONDS (default 300), since a new custom domain can take a few minutes.

const urls = process.argv.slice(2).map((u) => (u || "").replace(/\/+$/, "")).filter(Boolean);
if (!urls.length) {
  console.log("No URL given, skipping smoke test.");
  process.exit(0);
}
const waitSeconds = Number(process.env.SMOKE_WAIT_SECONDS || 300);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const expectOffline = process.env.EXPECT_OFFLINE === "true";

async function check(base) {
  if (expectOffline) {
    const res = await fetch(`${base}/login`, { headers: { "cache-control": "no-cache" } });
    const html = await res.text();
    return res.status === 200 && html.includes("Coming soon") && !html.includes("Welcome back") ? null : `expected the coming-soon page, got ${res.status}`;
  }
  const login = await fetch(`${base}/login`, { headers: { "cache-control": "no-cache" } });
  if (login.status !== 200) return `GET /login answered ${login.status}`;
  const html = await login.text();
  if (html.includes("runs as a demo")) return "the site is running the demo: the Supabase settings didn't reach the build";
  const dash = await fetch(`${base}/dashboard`, { redirect: "manual" });
  if (![302, 303, 307, 308].includes(dash.status)) return `GET /dashboard answered ${dash.status}, expected a redirect to sign in`;
  return null;
}

const deadline = Date.now() + waitSeconds * 1000;
let last = "";
while (Date.now() < deadline) {
  for (const base of urls) {
    try {
      const problem = await check(base);
      if (!problem) {
        console.log(expectOffline ? `OK: ${base} shows the coming-soon page.` : `OK: ${base} is up and connected to Supabase.`);
        process.exit(0);
      }
      last = `${base}: ${problem}`;
      if (problem.includes("demo")) {
        console.error(`::error::${last}`);
        process.exit(1);
      }
    } catch (err) {
      last = `${base}: ${err?.cause?.code || err.message}`;
    }
  }
  console.log(`Not ready yet (${last}). Retrying in 15s...`);
  await sleep(15000);
}
console.error(`::error::Smoke test failed after ${waitSeconds}s. Last problem: ${last}`);
process.exit(1);
