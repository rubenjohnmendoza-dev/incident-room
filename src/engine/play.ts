import { act, advance, begin, costOf, harmOf, HORIZON, judge, look, type Judgement, type World } from "./kernel.ts";
import type { Check, Play, Scenario } from "./types.ts";

export interface Finding { readonly check: string; readonly at: number; readonly lines: readonly string[] }
/** The incident before the decision: the past, and the checks so far. */
export interface Inquiry { readonly world: World; readonly findings: readonly Finding[] }

export function investigate(s: Scenario, checks: readonly string[]): Inquiry {
  const world = begin(s);
  const findings = checks.map((id) => {
    const check = checkOf(s, id);
    advance(s, world, world.now + check.minutes);
    return { check: id, at: world.now, lines: look(s, world, check.probe) };
  });
  return { world, findings };
}
const checkOf = (s: Scenario, id: string): Check => {
  const check = s.checks.find((c) => c.id === id);
  if (!check) throw new Error(`Unknown check: ${id}`);
  return check;
};

export interface Outcome {
  readonly world: World;
  /** The minute at which the player was finished. */
  readonly resolvedAt: number;
  readonly judgement: Judgement;
  readonly harm: number;
  readonly cost: number;
}
/** Plays the checks, the choice, and then the rest of the shift. */
export function resolve(s: Scenario, checks: readonly string[], choice: string): Outcome {
  const chosen = s.choices.find((c) => c.id === choice);
  if (!chosen) throw new Error(`Unknown choice: ${choice}`);
  let world = investigate(s, checks).world;
  for (const action of chosen.actions) world = act(s, world, action);
  const resolvedAt = world.now;
  advance(s, world, HORIZON);
  const judgement = judge(s, world);
  return { world, resolvedAt, judgement, harm: harmOf(judgement), cost: costOf(judgement) };
}

export function subsets<T>(items: readonly T[]): T[][] {
  return items.reduce<T[][]>((all, item) => [...all, ...all.map((x) => [...x, item])], [[]]);
}
export const recommended = (s: Scenario): Play => ({ scenario: s.id, checks: s.checks.filter((c) => c.key).map((c) => c.id), cause: s.answer.cause, choice: s.answer.choice });

export interface Par { readonly minutes: number; readonly cost: number; readonly worstHarm: number }
const pars = new WeakMap<Scenario, Par>();
/** What the recommended play takes, and the worst that any play can do. */
export function parOf(s: Scenario): Par {
  let par = pars.get(s);
  if (!par) {
    const best = recommended(s);
    const { resolvedAt, cost } = resolve(s, best.checks, best.choice);
    const plays = subsets(s.checks.map((c) => c.id)).flatMap((checks) => s.choices.map((c) => resolve(s, checks, c.id).harm));
    par = { minutes: resolvedAt, cost, worstHarm: Math.max(...plays) };
    pars.set(s, par);
  }
  return par;
}

export const WEIGHTS = { harm: 40, diagnosis: 20, audit: 20, time: 10, cost: 10 } as const;
export interface Score { readonly harm: number; readonly diagnosis: number; readonly audit: number; readonly time: number; readonly cost: number; readonly total: number }
/** Computed from the choices each time. Nothing stores a score. */
export function scoreOf(s: Scenario, play: Play, outcome = resolve(s, play.checks, play.choice)): Score {
  const par = parOf(s);
  const avoided = 1 - outcome.harm / par.worstHarm;
  const { facts } = outcome.judgement;
  const within = (points: number, max: number): number => Math.round(Math.min(max, Math.max(0, points)) * avoided);
  const harm = Math.floor(WEIGHTS.harm * avoided);
  const diagnosis = play.cause === s.answer.cause ? WEIGHTS.diagnosis : 0;
  const audit = Math.max(0, WEIGHTS.audit - 10 * facts.filter((f) => !f.ok).length);
  const time = within(WEIGHTS.time - Math.floor((outcome.resolvedAt - par.minutes) / 3), WEIGHTS.time);
  const cost = within(WEIGHTS.cost - Math.floor((outcome.cost - par.cost) / 5_000), WEIGHTS.cost);
  return { harm, diagnosis, audit, time, cost, total: harm + diagnosis + audit + time + cost };
}

export type Verdict = "right" | "lucky" | "costly" | "harm";
/** "Lucky" means no harm, but the log rests on a guess or a false entry. */
export function verdictOf(s: Scenario, play: Play, outcome: Outcome): Verdict {
  if (outcome.harm > 0) return "harm";
  if (play.choice === s.answer.choice) return "right";
  return outcome.judgement.facts.some((f) => !f.ok) ? "lucky" : "costly";
}
