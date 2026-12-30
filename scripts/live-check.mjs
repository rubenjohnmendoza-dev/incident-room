/** Checks a deployed site: node scripts/live-check.mjs [address]. Writes results/live-check.json. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "https://incident-room.rubenmendoza.workers.dev";
const get = (path, init) => fetch(base + path, { ...init, signal: AbortSignal.timeout(20_000) });
const results = [];
let started = 0;
const check = async (name, run) => {
  const place = started++;
  let passed = false, note = "";
  try { passed = (await run()) === true; } catch (error) { note = error.message; }
  results[place] = { name, passed, ...(note ? { note } : {}) };
};
const same = async (path) => Buffer.from(await (await get(path)).arrayBuffer()).equals(readFileSync(`public${path}`));

await Promise.all([
  check("the briefing answers 200", async () => (await get("/")).status === 200),
  check("an address inside the app answers 200", async () => (await get("/incident/double-charge")).status === 200),
  check("the script is the one that was built here", () => same("/app.js")),
  check("the style sheet is the one from here", () => same("/app.css")),
  check("a missing file is a 404", async () => (await get("/nothing.js")).status === 404),
  check("POST is refused", async () => (await get("/", { method: "POST" })).status === 405),
  check("DELETE is refused", async () => (await get("/", { method: "DELETE" })).status === 405),
  check("the policy forbids inline scripts and connections", async () => {
    const policy = (await get("/")).headers.get("content-security-policy");
    return ["script-src 'self';", "connect-src 'none'", "frame-ancestors 'none'", "trusted-types 'none'"].every((x) => policy.includes(x)) && !policy.includes("unsafe");
  }),
  check("a missing file and a refusal have the policy too", async () => (await Promise.all([get("/nothing.js"), get("/", { method: "POST" })])).every((r) => r.headers.has("content-security-policy"))),
  check("no cookie is set", async () => (await get("/")).headers.get("set-cookie") === null),
  check("HTTP is sent to HTTPS, or refused", async () => { const r = await fetch(base.replace("https:", "http:"), { redirect: "manual", signal: AbortSignal.timeout(20_000) }); return base.startsWith("http:") || r.status !== 200; }),
]);
for (const r of results) console.log(`${r.passed ? "ok  " : "FAIL"} ${r.name}${r.note ? ` (${r.note})` : ""}`);
const passed = results.filter((r) => r.passed).length;
console.log(`${passed} of ${results.length} checks passed on ${base}`);
if (base.startsWith("https:")) {
  mkdirSync("results", { recursive: true });
  writeFileSync("results/live-check.json", `${JSON.stringify({ address: base, date: new Date().toISOString().slice(0, 10), results }, null, 2)}\n`);
}
process.exitCode = passed === results.length ? 0 : 1;
