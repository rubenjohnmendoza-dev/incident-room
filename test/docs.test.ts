import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SCENARIOS } from "../src/engine/scenarios/index.ts";
import { PROJECTS, SOURCES } from "../src/engine/sources.ts";

const read = (file: string): string => readFileSync(file, "utf8");
const files = (dir: string, end: string): string[] => readdirSync(dir).filter((f) => f.endsWith(end)).map((f) => `${dir}/${f}`);
const DOCS = ["README.md", ...files("docs", ".md")];

describe("AT-28 the documents", () => {
  it("name only acceptance tests that exist, and none is missing", () => {
    const wanted = [...read("docs/acceptance-tests.md").matchAll(/^\| (AT-\d\d) \|/gm)].map((m) => m[1]!);
    const tests = [...files("test", ".ts"), ...files("e2e", ".ts")].map(read).join("\n");
    expect(wanted).toHaveLength(28);
    expect(wanted.filter((id) => !new RegExp(`(it|test|describe)[^\\n]*${id}`).test(tests))).toEqual([]);
    const rows = read("docs/threat-model.md").split("\n").filter((l) => /^\| \d+ \|/.test(l));
    expect(rows).toHaveLength(12);
    for (const row of rows) for (const id of row.match(/AT-\d\d/g) ?? []) expect(wanted).toContain(id);
  });

  it("give the same numbers as the code and the live check", () => {
    const readme = read("README.md");
    const faults = read("scripts/sabotage.mjs").match(/^  \["(score|determinism|engine|source|scenario|schema|code|progress|worker): /gm)!.length;
    const live = JSON.parse(read("results/live-check.json")) as { results: { passed: boolean }[] };
    const cited = Object.keys(SOURCES).length;
    for (const text of [`${faults} of ${faults} caught`, `Puts in ${faults} faults`, `${cited} of ${cited}`, `${live.results.filter((r) => r.passed).length} of ${live.results.length} |`, `${7 + 3 * SCENARIOS.length} screens`, "2,240"]) expect(readme).toContain(text);
  });

  it("list every scenario, and link to the commits that the game cites", () => {
    const readme = read("README.md");
    for (const s of SCENARIOS) for (const file of ["README.md", "docs/product-design.md"]) expect([file, read(file).includes(s.title)]).toEqual([file, true]);
    const commits = Object.values(PROJECTS).map((p) => p.commit);
    const linked = [...readme.matchAll(/\/blob\/([0-9a-f]+)\//g)].map((m) => m[1]!);
    expect(linked.length).toBeGreaterThan(10);
    for (const commit of linked) expect(commits.some((c) => c.startsWith(commit))).toBe(true);
  });

  // Reads the other repositories next to this one, or from GitHub if they aren't there.
  it("AT-12 cite lines that are in the cited files", { timeout: 60_000 }, () => {
    const count = Object.keys(SOURCES).length;
    expect(execFileSync(process.execPath, ["scripts/sources.mjs"], { encoding: "utf8" })).toContain(`${count} of ${count} cited lines are in their files.`);
  });

  it("have no broken links to files", () => {
    for (const file of DOCS) for (const [, target] of read(file).matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) {
      expect([file, target, existsSync(path.join(path.dirname(file), target!))]).toEqual([file, target, true]);
    }
  });
});
