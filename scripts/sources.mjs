/**
 * Compares every cited line with the file it comes from, at the pinned commit.
 *
 *   npm run sources              check
 *   npm run sources -- --write   also fill in the line numbers
 *
 * It reads a copy of the project next to this one if there is one, and GitHub if not.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const FILE = "data/sources.json";
const data = JSON.parse(readFileSync(FILE, "utf8"));
const write = process.argv.includes("--write");

async function textOf({ repo, commit }, path) {
  const local = `../${repo.split("/")[1]}`;
  if (existsSync(`${local}/.git`)) {
    try {
      return execFileSync("git", ["-C", local, "show", `${commit}:${path}`], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
    } catch { /* The copy may be older than the commit. */ }
  }
  const response = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${path}`, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.text();
}

const files = new Map();
const problems = [];
await Promise.all(Object.entries(data.sources).map(async ([id, source]) => {
  const project = data.projects[source.project];
  const name = `${source.project}/${source.path}`;
  if (!files.has(name)) files.set(name, textOf(project, source.path));
  try {
    const line = (await files.get(name)).split(/\r?\n/).findIndex((l) => l.includes(source.quote)) + 1;
    if (line === 0) problems.push(`${id}: the line is not in ${name}`);
    else if (write) source.line = line;
    else if (source.line !== line) problems.push(`${id}: the line is ${line}, not ${source.line}`);
  } catch (error) {
    problems.push(`${id}: ${error.message}`);
  }
}));
if (write) writeFileSync(FILE, `${JSON.stringify(data, null, 2)}\n`);
for (const problem of problems) console.log(problem);
console.log(`${Object.keys(data.sources).length - problems.length} of ${Object.keys(data.sources).length} cited lines are in their files.`);
process.exitCode = problems.length ? 1 : 0;
