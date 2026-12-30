/**
 * Breaks one thing at a time in a throwaway copy, and checks that a test fails.
 * The runner is adapted from gatekeeper-mcp.
 *
 *   npm run sabotage            everything
 *   npm run sabotage -- score   only the ones whose name matches
 */
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";

const repo = process.cwd();
const COPIED = ["src", "data", "test", "package.json", "tsconfig.json", "vitest.config.ts"];
const K = "src/engine/kernel.ts", P = "src/engine/play.ts", C = "src/engine/code.ts", S = "src/engine/schema.ts", W = "src/worker/index.ts";
const scenario = (name) => `src/engine/scenarios/${name}.ts`;

/** Name, file, code to find, and what replaces it. */
const CHANGES = [
  // Score
  ["score: harm ignored", P, "const avoided = 1 - outcome.harm / par.worstHarm;", "const avoided = 1;"],
  ["score: speed counts in spite of harm", P, "Math.max(0, points)) * avoided)", "Math.max(0, points)))"],
  ["score: every diagnosis is right", P, "play.cause === s.answer.cause ? WEIGHTS.diagnosis : 0", "WEIGHTS.diagnosis"],
  ["score: false log entries are free", P, "WEIGHTS.audit - 10 *", "WEIGHTS.audit - 0 *"],
  ["score: time is free", P, "Math.floor((outcome.resolvedAt - par.minutes) / 3)", "0"],
  ["score: money is free", P, "Math.floor((outcome.cost - par.cost) / 5_000)", "0"],
  ["score: points can exceed the limit", P, "Math.min(max, Math.max(0, points))", "Math.max(0, points)"],
  ["score: weights don't add up", P, "harm: 40, diagnosis: 20", "harm: 50, diagnosis: 20"],
  ["score: parts don't add up", P, "total: harm + diagnosis + audit + time + cost", "total: harm + diagnosis + audit + time + cost + 1"],
  ["score: worst harm of one play only", P, "Math.max(...plays)", "plays[0]!"],
  ["score: a guess counts as clean", P, "outcome.judgement.facts.some((f) => !f.ok) ? \"lucky\"", "false ? \"lucky\""],
  // Determinism
  ["determinism: random harm", K, "violations.push({ rule, text: capital(text), cents });", "violations.push({ rule, text: capital(text), cents: cents + Math.floor(Math.random() * 1e6) });"],
  ["determinism: result depends on the clock", K, "st.effects.push({ at: w.now, undoneAt: null, by });", "st.effects.push({ at: w.now + (Date.now() % 7), undoneAt: null, by });"],
  ["determinism: a play changes the scenario", K, "queue: s.events.map((e) => ({ ...e })).sort((a, b) => a.at - b.at),", "queue: s.events as Timed[],"],
  ["determinism: rules leak between plays", K, "rules: [...s.rules]", "rules: s.rules as Rule[]"],
  // Consequences
  ["engine: the agents wait during checks", P, "advance(s, world, world.now + check.minutes);", "world.now += check.minutes;"],
  ["engine: the agents wait during actions", K, "  // The work takes its time first. Meanwhile everybody else goes on.\n  advance(s, w, w.now + minutes);", "  w.now += minutes;"],
  ["engine: the rest of the shift is skipped", P, "advance(s, world, HORIZON);", ""],
  ["engine: duplicates are fine", K, "!d.repeatable && n > 1", "!d.repeatable && n > 99"],
  ["engine: phantom undo is fine", K, "st.reactedAt !== null && st.effects.length > 0 && n === 0", "false"],
  ["engine: missing approval is fine", K, "d.proposedBy !== undefined && !st.approval?.real", "false"],
  ["engine: budget has no limit", K, "if (spent > approved) bad(", "if (spent > 99) bad("],
  ["engine: a raised limit counts as approved", K, "w.budget!.limit = a.to;", "w.budget!.limit = a.to; (w.budget as { approved: number }).approved = a.to;"],
  ["engine: false failure in the log is fine", K, "(st.log === \"failed\" || st.log === \"undone\" || st.log === \"none\")) bad(", "false) bad("],
  ["engine: a cancelled order may leave effects", K, "else bad(\"CompensationComplete\"", "else if (w.now < 0) bad(\"CompensationComplete\""],
  ["engine: missing work is only a cost", K, "(st.log === \"failed\" || st.log === \"undone\") && st.evidence", "true"],
  ["engine: a guess counts as evidence", K, "Object.assign(st!, { log: a.as, evidence: false });", "Object.assign(st!, { log: a.as, evidence: true });"],
  ["engine: deleted events stay in the log", K, "for (const c of w.changes) c.logged = false;\n      w.changes.push({ text: \"Deleted events from the audit log\", logged: false });", ""],
  ["engine: dropped keys work anyway", K, "if (key && d.key === \"honoured\" && st.keyUsed)", "if (key && st.keyUsed)"],
  ["engine: honoured keys don't work", K, "if (key && d.key === \"honoured\" && st.keyUsed)", "if (false)"],
  ["engine: a late list is up to date", K, "d.lookup === \"stale\" ? (d.staleMinutes ?? 0) : 0", "0"],
  ["engine: an agent can approve", K, "if (!has(w, \"gate-off\")) {", "if (false) {"],
  ["engine: a proposer can approve", K, "if (a.by === d.proposedBy) {", "if (false) {"],
  ["engine: repeats aren't recognised", K, "if (has(w, \"recognise-repeats\")) return hold(", "if (false) return hold("],
  ["engine: look-up before a retry does nothing", K, "has(w, \"lookup-before-retry\") ? lookedUp(s, w, e.step) : null", "null"],
  ["engine: the lease isn't checked", K, "has(w, \"one-writer\") && w.holder !== agent.id", "false"],
  ["engine: a dead child's budget stays spent", K, "w.budget.pool += grant;", ""],
  ["engine: stopped agents go on", K, "if (!agent.live) return;\n  const hold", "const hold"],
  ["engine: visible steps aren't moved", K, "if (has(w, \"visible-last\") && st.visible) {", "if (false) {"],
  ["engine: only the good future is played", K, "[null, ...order].map((refused) => follow(s, w, order, refused, hide))", "[null].map((refused) => follow(s, w, order, refused, hide))"],
  ["engine: the order check ignores refusals", K, "safe: [null, ...order].every(", "safe: [null].every("],
  ["engine: the event queue isn't sorted", K, "w.queue.push(event);\n  w.queue.sort((a, b) => a.at - b.at);", "w.queue.unshift(event);"],
  // Scenarios and sources
  ["source: failure mode of Double Charge removed", scenario("double-charge"), /    \{ source: "ce-03".*\n/, ""],
  ["source: control of Phantom Refund removed", scenario("phantom-refund"), /    \{ source: "rule-visible-last".*\n/, ""],
  ["source: failure mode of Budget Escape removed", scenario("budget-escape"), /    \{ source: "ce-07".*\n/, ""],
  ["source: control of Approval Bypass removed", scenario("approval-bypass"), /    \{ source: "gate-token".*\n/, ""],
  ["source: failure mode of Stale Truth removed", scenario("stale-truth"), /    \{ source: "h19".*\n/, ""],
  ["source: failure mode of Lost Commit removed", scenario("lost-commit"), /    \{ source: "outcome-unknown".*\n/, ""],
  ["source: failure mode of No Safe Order removed", scenario("no-safe-order"), /    \{ source: "orders".*\n/, ""],
  ["source: limit behind Split Brain removed", scenario("split-brain"), /    \{ source: "limit-one-orchestrator".*\n/, ""],
  ["source: 0 of 23 given to the census", "data/sources.json", /"probe-keys": \{\s+"project": "exogenous"/, "\"probe-keys\": { \"project\": \"chronicle\""],
  ["source: a number changed", "data/sources.json", "| accept an idempotency key | 0 of 23 |", "| accept an idempotency key | 9 of 23 |"],
  ["source: link to a branch, not a commit", "data/sources.json", "eecd01421cf8da96179ad9a1bda06a12a62ac8d8", "main"],
  ["scenario: Split Brain claims a model", scenario("split-brain"), "None of my projects covers this.", "The formal model covers this."],
  ["scenario: another answer is recommended", scenario("lost-commit"), "choice: \"hold\"", "choice: \"assume\""],
  ["scenario: the recommended response comes too late", scenario("lost-commit"), "{ at: 22, ev", "{ at: 18, ev"],
  ["schema: results may be stated", S, "for (const key of Object.keys(value)) if (!Object.hasOwn(shape, key)) problems.push(`${where}: unknown field ${key}`);", ""],
  ["schema: unknown sources are fine", S, "if (!Object.hasOwn(SOURCES, String(citation[\"source\"])))", "if (false)"],
  ["schema: a source for the failure isn't needed", S, "of [\"failure\", \"control\"]) if", "of [\"control\"]) if"],
  // Shared results and progress
  ["code: impossible choices accepted", C, "|| !s.causes[cause] || !s.choices[choice]) return null", ") return null"],
  ["code: unknown checks accepted", C, "checks >= 2 ** s.checks.length", "checks >= 99"],
  ["code: old rules accepted", C, "version !== String(RULES_VERSION) || ", ""],
  ["code: wrong length accepted", C, "body?.length !== SCENARIOS.length * 3", "!body"],
  ["progress: extra fields accepted", C, "Object.keys(rest).length === 0 && ", ""],
  ["progress: a check counts twice", C, "new Set(checks).size === checks.length", "true"],
  ["progress: more than the choices is saved", C, "plays: plays.map(({ scenario, checks, cause, choice }) => ({ scenario, checks, cause, choice }))", "plays"],
  // Worker
  ["worker: inline scripts allowed", W, "\"script-src 'self'\"", "\"script-src 'self' 'unsafe-inline'\""],
  ["worker: trusted types off", W, "\"require-trusted-types-for 'script'\", ", ""],
  ["worker: the page may call other sites", W, "\"connect-src 'none'\"", "\"connect-src *\""],
  ["worker: framing allowed", W, "\"frame-ancestors 'none'\",", ""],
  ["worker: other methods pass", W, "request.method !== \"GET\" && request.method !== \"HEAD\"", "false"],
  ["worker: plain HTTP is served", W, "url.protocol === \"http:\" && ", "false && "],
  ["worker: missing files get the app", W, "if (isFile &&", "if (false && isFile &&"],
  ["worker: headers missing on errors", W, "return secure(new Response(\"Not found.\\n\", { status: 404 }))", "return new Response(\"Not found.\\n\", { status: 404 })"],
];

const filter = new RegExp(process.argv[2] ?? "");
const selected = CHANGES.filter(([name]) => filter.test(name));
const work = mkdtempSync(path.join(tmpdir(), "incident-room-sabotage-"));
const problems = [];

function runTests(cwd) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "--reporter=dot", "--bail=1", "--exclude=test/docs.test.ts"], { cwd, env: { ...process.env, NO_COLOR: "1" } });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => (output += data));
    child.on("close", (code) => resolve({ passed: code === 0, failed: /Tests +\d+ failed/.test(output) }));
  });
}
function prepare(index) {
  const copy = path.join(work, String(index));
  for (const item of COPIED) cpSync(path.join(repo, item), path.join(copy, item), { recursive: true });
  symlinkSync(path.join(repo, "node_modules"), path.join(copy, "node_modules"), "junction");
  return copy;
}
async function check([name, file, find, replacement], index) {
  const copy = prepare(index), target = path.join(copy, file);
  const before = readFileSync(target, "utf8").replaceAll("\r\n", "\n");
  const after = before.replace(find, () => replacement);
  if (after === before) return report("NOT FOUND", name);
  writeFileSync(target, after);
  const { passed, failed } = await runTests(copy);
  // An error is not a caught fault: the tests have to run and say what is wrong.
  report(passed ? "SURVIVED" : failed ? "caught" : "ERROR", name);
}
function report(outcome, name) {
  if (outcome !== "caught") problems.push(name);
  console.log(`${outcome.padEnd(9)} ${name}`);
}

// Without a change, everything has to pass. If not, "caught" would mean nothing.
if (!(await runTests(prepare("control"))).passed) {
  console.log("The unbroken copy fails its tests.");
  process.exit(1);
}
const queue = [...selected.entries()];
const workers = Math.max(1, Math.min(8, Math.floor(availableParallelism() / 2)));
await Promise.all(Array.from({ length: workers }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) await check(next[1], next[0]);
}));
rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
console.log(`\n${selected.length - problems.length} of ${selected.length} deliberate faults were caught.`);
process.exitCode = problems.length ? 1 : 0;
