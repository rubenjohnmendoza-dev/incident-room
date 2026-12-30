import { describe, expect, it } from "vitest";
import { begin } from "../src/engine/kernel.ts";
import { SCENARIOS } from "../src/engine/scenarios/index.ts";
import { problemsIn } from "../src/engine/schema.ts";
import { linkTo, PROJECTS, SOURCES } from "../src/engine/sources.ts";

const copy = (): any => structuredClone(SCENARIOS[0]);

describe("the scenarios", () => {
  it("AT-15 all fit the schema, and there are eight", () => {
    expect(SCENARIOS).toHaveLength(8);
    for (const s of SCENARIOS) expect([s.id, problemsIn(s)]).toEqual([s.id, []]);
  });

  it.each<[string, (s: any) => void, string]>([
    ["a stated result", (s) => { s.choices[0].outcome = "The customer is charged twice"; }, "choices[0]: unknown field outcome"],
    ["a stated score", (s) => { s.choices[0].points = 40; }, "choices[0]: unknown field points"],
    ["harm in an action", (s) => { s.choices[1].actions[0].harmCents = 5; }, "choices[1].actions[0]: unknown field harmCents"],
    ["an unknown action", (s) => { s.choices[1].actions[0].do = "win"; }, "choices[1].actions[0]: unknown do"],
    ["an inherited name as an action", (s) => { s.choices[1].actions[0].do = "constructor"; }, "choices[1].actions[0]: unknown do"],
    ["an unknown event", (s) => { s.events[0].ev = "magic"; }, "events[0]: unknown ev"],
    ["an event for a step that isn't there", (s) => { s.events[0].step = "nothing"; }, "events[0]: step is missing or wrong"],
    ["an unknown rule", (s) => { s.rules = ["be-careful"]; }, "rules must list known rules"],
    ["an answer that isn't a choice", (s) => { s.answer.choice = "none"; }, "answer.choice must be one of wait, key, reset, look, paid"],
    ["a source that doesn't exist", (s) => { s.citations[0].source = "a-blog"; }, "citations[0]: unknown source a-blog"],
    ["no source for the failure", (s) => { s.citations = s.citations.filter((c: any) => c.role !== "failure"); }, "No source for the failure"],
    ["no source for the control", (s) => { s.citations = s.citations.filter((c: any) => c.role !== "control"); }, "No source for the control"],
    ["two choices with one id", (s) => { s.choices[1].id = "wait"; }, "choices: two entries have the same id"],
    ["an empty text", (s) => { s.postmortem.limits = " "; }, "postmortem: limits is missing or wrong"],
    ["too few choices", (s) => { s.choices = s.choices.slice(2, 4); }, "choices: 2 entries, but 3 to 5 are allowed"],
    ["a stale lookup without its lag", (s) => { s.steps[0].lookup = "stale"; }, "steps[0]: a stale lookup needs staleMinutes, and only that"],
    ["half a cent", (s) => { s.steps[0].amountCents = 0.5; }, "steps[0]: amountCents is missing or wrong"],
  ])("AT-15 are refused with %s", (_, spoil, problem) => {
    const s = copy();
    spoil(s);
    expect(problemsIn(s)).toContain(problem);
  });

  it("AT-15 are refused if they aren't objects", () => {
    for (const x of [null, 5, "text", []]) expect(problemsIn(x)).not.toEqual([]);
    expect(problemsIn({}).length).toBeGreaterThan(10);
  });

  it("have situations that agree with the played past", () => {
    const steps = Object.fromEntries(SCENARIOS.map((s) => [s.id, begin(s).steps]));
    expect(steps["double-charge"]!["charge"]).toMatchObject({ log: "unknown", calls: 2 });
    expect(steps["phantom-refund"]!["refund"]).toMatchObject({ log: "done", reactedAt: -30 });
    expect(steps["phantom-refund"]!["cover"]!.log).toBe("failed");
    expect(steps["stale-truth"]!["book"]!.effects).toHaveLength(1);
    expect(steps["split-brain"]!["book"]).toMatchObject({ log: "done", calls: 1 });
    const budget = begin(SCENARIOS[2]!);
    expect(budget.agents.map((a) => [a.id, a.live, a.left])).toEqual([["c1", false, 0], ["c2", true, 2], ["c3", true, 2], ["c4", false, null]]);
    expect(budget.budget).toEqual({ approved: 4, limit: 4, spent: 1, pool: 0 });
  });
});

describe("the sources", () => {
  /** The exact sources of each incident. Taking one away has to be a decision, not an accident. */
  const EXPECTED: Record<string, { failure: string[]; control: string[] }> = {
    "double-charge": { failure: ["ce-03", "probe-keys"], control: ["op-lookup"] },
    "phantom-refund": { failure: ["ce-06", "ce-13"], control: ["rule-visible-last"] },
    "budget-escape": { failure: ["ce-07"], control: ["rule-budget"] },
    "approval-bypass": { failure: ["gate-injection"], control: ["gate-token", "gate-self"] },
    "stale-truth": { failure: ["h19", "ce-08"], control: ["op-ask"] },
    "lost-commit": { failure: ["outcome-unknown", "replan"], control: ["neither"] },
    "no-safe-order": { failure: ["orders"], control: ["rule-visible-last"] },
    "split-brain": { failure: ["limit-one-orchestrator", "limit-two-mediators"], control: ["op-one"] },
  };

  it("AT-11 name the failure mode and the control of each incident", () => {
    const of = (id: string, role: string) => SCENARIOS.find((s) => s.id === id)!.citations.filter((c) => c.role === role).map((c) => c.source);
    for (const s of SCENARIOS) expect([s.id, { failure: of(s.id, "failure"), control: of(s.id, "control") }]).toEqual([s.id, EXPECTED[s.id]]);
  });

  it("AT-11 link to a line at a fixed commit, and all of them are used", () => {
    for (const p of Object.values(PROJECTS)) expect(p.commit).toMatch(/^[0-9a-f]{40}$/);
    for (const [id, s] of Object.entries(SOURCES)) {
      expect(s.line).toBeGreaterThan(0);
      expect(s.quote.length).toBeGreaterThan(30);
      expect(linkTo(id)).toMatch(/^https:\/\/github\.com\/rubenjohnmendoza-dev\/[\w-]+\/blob\/[0-9a-f]{40}\/[\w./-]+(\?plain=1)?#L\d+$/);
    }
    const used = new Set(SCENARIOS.flatMap((s) => s.citations.map((c) => c.source)));
    expect(Object.keys(SOURCES).filter((id) => !used.has(id))).toEqual([]);
  });

  it("AT-13 hold the numbers that the game repeats", () => {
    expect(SOURCES["probe-keys"]!.quote).toContain("0 of 23");
    expect(SOURCES["census-keys"]!.quote).toContain("14 of 680");
    expect(SOURCES["neither"]!.quote).toContain("89%");
    expect(SOURCES["ce-07"]!.quote).toContain("4 → **5**");
    expect(SOURCES["h19"]!.quote).toContain("400 ms");
  });

  it("AT-14 say for Split Brain that no model covers it", () => {
    const s = SCENARIOS.find((x) => x.id === "split-brain")!;
    expect(s.postmortem.limits).toMatch(/None of my projects covers this.*no counterexample.*common practice, not a result of mine/);
    expect(s.citations.some((c) => c.source.startsWith("ce-"))).toBe(false);
    expect(SOURCES["limit-one-orchestrator"]!.quote).toContain("isn't modelled");
  });

  it("give 0 of 23 to the probe, not to the census", () => {
    expect(SOURCES["probe-keys"]!.project).toBe("exogenous");
    expect(SOURCES["census-keys"]!.project).toBe("chronicle");
  });
});
