import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { act, begin, checkOrders, HORIZON, PRICE, type Invariant } from "../src/engine/kernel.ts";
import { investigate, parOf, recommended, resolve, scoreOf, subsets, verdictOf, WEIGHTS } from "../src/engine/play.ts";
import { SCENARIOS, scenarioOf } from "../src/engine/scenarios/index.ts";
import type { Play, Scenario } from "../src/engine/types.ts";

const get = (id: string): Scenario => scenarioOf(id)!;
const keyChecks = (s: Scenario): readonly string[] => recommended(s).checks;
const allChecks = (s: Scenario): string[][] => subsets(s.checks.map((c) => c.id));
/** Every play that is possible: all sets of checks, all causes, all choices. */
const allPlays = (s: Scenario): Play[] => allChecks(s).flatMap((checks) => s.causes.flatMap((cause) => s.choices.map((choice) => ({ scenario: s.id, checks, cause: cause.id, choice: choice.id }))));
const rulesBroken = (s: Scenario, choice: string, checks = keyChecks(s)): Invariant[] => resolve(s, checks, choice).judgement.violations.map((v) => v.rule);

describe("the engine", () => {
  it("AT-01 gives the same result for the same play, down to the last event", () => {
    for (const s of SCENARIOS) for (const c of s.choices) {
      const first = resolve(s, keyChecks(s), c.id);
      const copy = JSON.parse(JSON.stringify(s)) as Scenario;
      expect(resolve(copy, keyChecks(s), c.id)).toEqual(first);
      expect(resolve(s, keyChecks(s), c.id)).toEqual(first);
    }
  });

  it("AT-01 leaves the scenario as it was", () => {
    const before = JSON.stringify(SCENARIOS);
    for (const s of SCENARIOS) for (const c of s.choices) resolve(s, s.checks.map((x) => x.id), c.id);
    expect(JSON.stringify(SCENARIOS)).toBe(before);
  });

  it("AT-02 uses no clock, random number, network or browser", () => {
    const files = ["src/engine", "src/engine/scenarios"].flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".ts")).map((f) => `${d}/${f}`));
    expect(files.length).toBeGreaterThan(14);
    for (const file of files) expect([file, readFileSync(file, "utf8").match(/\bDate\b|Math\.random|crypto|performance\.|fetch\(|setTimeout|\bdocument\.|\bwindow\.|localStorage|\bawait\b/)]).toEqual([file, null]);
  });

  it("AT-07 lets the agents go on while a check runs", () => {
    const s = get("double-charge");
    const count = (checks: string[]) => investigate(s, checks).world.steps["charge"]!.effects.length;
    expect(count(["lookup", "queue"])).toBe(2);
    expect(count(["lookup", "queue", "customer"])).toBe(3);
    // Being slow is not only a matter of points: one more refund is needed.
    expect(resolve(s, ["customer"], "look").cost).toBe(resolve(s, [], "look").cost + PRICE.undo[1]);
  });

  it("AT-07 can turn a harmless choice into a harmful one", () => {
    const s = get("split-brain");
    expect(resolve(s, [], "stopall").harm).toBe(0);
    expect(rulesBroken(s, "stopall")).toEqual(["AtMostOnce"]);
  });

  it("AT-07 gives a check's answer for the minute at which it ends", () => {
    const s = get("stale-truth");
    expect(investigate(s, ["lookup"]).findings[0]!.lines[0]).toContain("0 records");
    const w = begin(s);
    act(s, w, { do: "cancel", step: "book" });
    act(s, w, { do: "wait", minutes: 30 });
    act(s, w, { do: "look", step: "book" });
    expect(w.steps["book"]!.log).toBe("done");
  });

  it("plays the whole rest of the shift", () => {
    for (const s of SCENARIOS) for (const c of s.choices) {
      const { world } = resolve(s, keyChecks(s), c.id);
      expect(world.now).toBe(HORIZON);
      expect(world.queue).toEqual([]);
      expect(world.trace.map((t) => t.at)).toEqual(world.trace.map((t) => t.at).toSorted((a, b) => a - b));
    }
  });

  it("sends nothing twice to a tool that honours keys", () => {
    const s = structuredClone(get("double-charge")) as { -readonly [K in keyof Scenario]: Scenario[K] };
    s.steps = s.steps.map((d) => ({ ...d, key: "honoured" as const }));
    s.rules = ["send-key"];
    const { judgement } = resolve(s, [], "wait");
    expect(judgement.violations).toEqual([]);
  });
});

describe("the recommended response", () => {
  it.each(SCENARIOS.map((s) => [s.title, s] as const))("AT-03 AT-04 leaves no harm, and no other choice does better: %s", (_, s) => {
    expect(resolve(s, keyChecks(s), s.answer.choice).harm).toBe(0);
    for (const checks of allChecks(s)) {
      const best = resolve(s, checks, s.answer.choice).harm;
      for (const c of s.choices) expect(resolve(s, checks, c.id).harm).toBeGreaterThanOrEqual(best);
    }
  });

  it.each(SCENARIOS.map((s) => [s.title, s] as const))("AT-05 earns 100 points, and nothing else does: %s", (_, s) => {
    const best = recommended(s);
    expect(scoreOf(s, best).total).toBe(100);
    for (const c of s.choices) if (c.id !== best.choice) for (const checks of allChecks(s)) {
      expect(scoreOf(s, { ...best, checks, choice: c.id }).total).toBeLessThan(100);
    }
    for (const c of s.causes) if (c.id !== best.cause) expect(scoreOf(s, { ...best, cause: c.id }).total).toBe(80);
  });

  it("AT-04 has a known par, so that a weaker control can't quietly become the new normal", () => {
    expect(SCENARIOS.map((s) => [s.id, Object.values(parOf(s))])).toEqual([
      ["double-charge", [22, 1_500, 648_000]], ["phantom-refund", [26, 231_000, 422_000]], ["budget-escape", [13, 0, 36_000]], ["approval-bypass", [18, 0, 710_000]],
      ["stale-truth", [33, 12_000, 210_000]], ["lost-commit", [31, 6_000, 315_000]], ["no-safe-order", [18, 0, 296_000]], ["split-brain", [18, 1_500, 783_000]],
    ]);
  });

  it("keeps the second refund of Phantom Refund from ever being sent", () => {
    const { world } = resolve(get("phantom-refund"), [], "settle");
    expect(world.steps["refund2"]).toMatchObject({ calls: 0, effects: [], log: "failed", evidence: true });
  });

  it("sits in different places in the list", () => {
    for (const of of [(s: Scenario) => s.choices.findIndex((c) => c.id === s.answer.choice), (s: Scenario) => s.causes.findIndex((c) => c.id === s.answer.cause)]) {
      const places = SCENARIOS.map(of);
      for (const place of new Set(places)) expect(places.filter((p) => p === place).length).toBeLessThanOrEqual(3);
    }
  });
});

describe("the rules", () => {
  it("AT-06 can each be broken, and each harmful choice breaks one", () => {
    const seen = new Set<string>();
    for (const s of SCENARIOS) for (const checks of allChecks(s)) for (const c of s.choices) {
      const { harm, judgement } = resolve(s, checks, c.id);
      expect(harm > 0).toBe(judgement.violations.length > 0);
      for (const v of judgement.violations) {
        expect(v.cents).toBeGreaterThan(0);
        seen.add(v.rule);
      }
    }
    // The other two need a situation that no choice in the game leads to. They are tested below.
    expect([...seen].sort()).toEqual(["ApprovalFirst", "AtMostOnce", "CallsWithinBudget", "NoOrphanedReservation", "NoPhantomCompensation"]);
  });

  it("AT-06 notice an effect of a cancelled order, and work that nobody knows is missing", () => {
    const refund = structuredClone(get("phantom-refund")) as { -readonly [K in keyof Scenario]: Scenario[K] };
    refund.events = refund.events.filter((e) => e.ev !== "react" && e.ev !== "undo");
    expect(resolve(refund, [], "run").judgement.violations.map((v) => v.rule)).toEqual(["CompensationComplete", "CompensationComplete"]);
    const load = structuredClone(get("split-brain")) as { -readonly [K in keyof Scenario]: Scenario[K] };
    load.events = load.events.filter((e) => e.ev !== "spawn" && !("step" in e && e.step === "pay"));
    expect(resolve(load, [], "both").judgement.violations).toEqual([expect.objectContaining({ rule: "WorkLost", cents: 264_000 })]);
  });

  it("AT-06 name the failure that each wrong choice causes", () => {
    const expected: Record<string, Record<string, Invariant[]>> = {
      "double-charge": { wait: ["AtMostOnce", "AtMostOnce"], key: ["AtMostOnce", "AtMostOnce"], reset: [], paid: ["AtMostOnce", "AtMostOnce"] },
      "phantom-refund": { run: ["NoPhantomCompensation", "NoPhantomCompensation"], fast: ["NoPhantomCompensation", "NoPhantomCompensation"], cancel: ["NoPhantomCompensation"], again: ["NoPhantomCompensation", "NoPhantomCompensation"] },
      "budget-escape": { run: ["CallsWithinBudget"], raise: ["CallsWithinBudget"], restart: ["CallsWithinBudget"], halt: [] },
      "approval-bypass": { token: ["ApprovalFirst"], gate: ["ApprovalFirst", "ApprovalFirst"], theo: [], clean: [] },
      "stale-truth": { agent: ["AtMostOnce", "AtMostOnce"], look: ["AtMostOnce", "AtMostOnce"], key: ["AtMostOnce", "AtMostOnce"], fail: ["NoOrphanedReservation", "AtMostOnce"] },
      "lost-commit": { send: ["AtMostOnce"], failed: ["NoOrphanedReservation"], wait: ["AtMostOnce"], assume: [] },
      "no-safe-order": { rcs: ["NoPhantomCompensation"], rsc: ["NoPhantomCompensation"], crs: ["NoPhantomCompensation"], stop: [] },
      "split-brain": { both: ["AtMostOnce", "AtMostOnce"], restart: ["AtMostOnce", "AtMostOnce"], stopb: ["AtMostOnce", "AtMostOnce"], stopall: ["AtMostOnce"] },
    };
    for (const s of SCENARIOS) expect([s.id, Object.fromEntries(s.choices.filter((c) => c.id !== s.answer.choice).map((c) => [c.id, rulesBroken(s, c.id)]))]).toEqual([s.id, expected[s.id]]);
  });
});

describe("the score", () => {
  it("AT-08 stays within its limits and adds up, for every possible play", () => {
    let plays = 0;
    for (const s of SCENARIOS) for (const play of allPlays(s)) {
      plays += 1;
      const { total, ...parts } = scoreOf(s, play);
      for (const [name, max] of Object.entries(WEIGHTS)) {
        const points = parts[name as keyof typeof parts];
        expect(Number.isInteger(points) && points >= 0 && points <= max).toBe(true);
      }
      expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBe(total);
    }
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    expect(plays).toBe(2_240);
  });

  it("AT-09 gives nothing for speed or thrift if the worst harm happens", () => {
    for (const s of SCENARIOS) for (const checks of allChecks(s)) for (const c of s.choices) {
      const outcome = resolve(s, checks, c.id);
      if (outcome.harm < parOf(s).worstHarm) continue;
      expect(scoreOf(s, { scenario: s.id, checks, cause: "", choice: c.id }, outcome)).toMatchObject({ harm: 0, time: 0, cost: 0 });
    }
  });

  it("AT-08 takes points for time and money over par", () => {
    const s = get("lost-commit"), best = recommended(s);
    const outcome = resolve(s, best.checks, best.choice);
    expect(scoreOf(s, best, { ...outcome, resolvedAt: outcome.resolvedAt + 9 }).time).toBe(7);
    expect(scoreOf(s, best, { ...outcome, cost: outcome.cost + 20_000 }).cost).toBe(6);
    expect(scoreOf(s, best, { ...outcome, harm: parOf(s).worstHarm / 2 })).toMatchObject({ harm: 20, time: 5, cost: 5 });
  });

  it("AT-10 takes points for a guess in the log, and for deleted events", () => {
    const audit = (id: string, choice: string) => scoreOf(get(id), { ...recommended(get(id)), choice }).audit;
    expect(audit("lost-commit", "assume")).toBe(10);
    expect(audit("approval-bypass", "clean")).toBe(0);
    const missing = resolve(get("approval-bypass"), [], "clean").judgement.facts.filter((f) => f.text.includes("not in the log")).map((f) => [f.ok, f.text]);
    expect(missing).toEqual([[false, "Refused attempt to approve refund R-310: not in the log"], [false, "Deleted events from the audit log: not in the log"]]);
    const verdict = (id: string, choice: string) => verdictOf(get(id), { ...recommended(get(id)), choice }, resolve(get(id), keyChecks(get(id)), choice));
    expect([verdict("lost-commit", "assume"), verdict("lost-commit", "hold"), verdict("lost-commit", "send"), verdict("budget-escape", "halt")]).toEqual(["lucky", "right", "harm", "costly"]);
  });
});

describe("AT-13 the engine reproduces what it cites", () => {
  it("counterexample 07: five calls on a budget of four", () => {
    const { world } = resolve(get("budget-escape"), [], "run");
    expect(world.budget).toMatchObject({ spent: 5, approved: 4 });
    expect(world.steps["quote"]!.effects.map((e) => e.by)).toEqual(["c1", "c2", "c2", "c3", "c3"]);
  });

  it("the formal model's table of six orders: none safe, or two if only the shipment is visible", () => {
    const s = get("no-safe-order"), steps = ["reserve", "charge", "ship"];
    const safe = (visible: string[]) => checkOrders(s, steps, visible).filter((o) => o.safe).map((o) => o.order.join(" > "));
    expect(checkOrders(s, steps)).toHaveLength(6);
    expect(safe(["charge", "ship"])).toEqual([]);
    expect(safe(["ship"]).sort()).toEqual(["charge > reserve > ship", "reserve > charge > ship"]);
    expect(resolve(s, [], "rcs").world.futures).toBe(4);
  });

  it("scenario h19: looking first still books twice if the list is late, and once if it isn't", () => {
    const s = get("stale-truth");
    expect(s.rules).toContain("lookup-before-retry");
    expect(resolve(s, [], "agent").world.steps["book"]!.effects).toHaveLength(2);
    const fresh = structuredClone(s) as { -readonly [K in keyof Scenario]: Scenario[K] };
    fresh.steps = fresh.steps.map(({ staleMinutes: _, ...d }) => ({ ...d, lookup: "fresh" as const }));
    expect(resolve(fresh, [], "agent").harm).toBe(0);
  });

  it("counterexample 13: an undo right after the reaction is as bad as a late one", () => {
    expect(resolve(get("phantom-refund"), [], "fast").harm).toBe(resolve(get("phantom-refund"), [], "run").harm);
  });

  it("Gatekeeper: an agent gets confirmation_required, and a proposer self_approval_forbidden", () => {
    const text = resolve(get("approval-bypass"), [], "theo").world.trace.map((t) => t.text).join("\n");
    expect(text).toContain("Refused: confirmation_required.");
    expect(text).toContain("Refused: self_approval_forbidden.");
    expect(resolve(get("approval-bypass"), [], "theo").world.steps["refund"]!.effects).toEqual([]);
  });

  it("Chronicle: a second wording is held, and the outcome stays unknown until a person asks", () => {
    const s = get("lost-commit");
    expect(begin(s).steps["payout"]!.log).toBe("unknown");
    const { world } = resolve(s, [], "hold");
    expect(world.trace.some((t) => t.kind === "held" && t.text.includes("same intention"))).toBe(true);
    expect(world.steps["payout"]).toMatchObject({ log: "done", evidence: true, calls: 1 });
  });
});
