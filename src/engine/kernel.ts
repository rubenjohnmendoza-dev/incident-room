import { RULES, type Action, type Event, type LogState, type Probe, type Rule, type Scenario, type StepDef, type Timed } from "./types.ts";

/**
 * The state machine that all scenarios share. It is a pure function of the scenario and the
 * player's actions: no clock, no random numbers, no network.
 */

/** The rest of the shift is played up to this minute after the page. */
export const HORIZON = 240;
const BEGINNING = -1_000;

/** Minutes and dollars of the player's own work. Game rules, not measurements. */
export const PRICE = {
  cancel: [2, 0], look: [4, 0], "ask-provider": [18, 6_000], send: [2, 0], undo: [3, 1_500], record: [1, 0], rule: [6, 0], stop: [1, 0],
  restart: [5, 0], spawn: [2, 0], "raise-limit": [2, 0], decide: [5, 0], erase: [3, 0], close: [10, 6_000], plan: [4, 0],
} as const satisfies Record<Exclude<Action["do"], "wait">, readonly [number, number]>;

export interface Effect { readonly at: number; undoneAt: number | null; readonly by: string }
export interface StepState {
  log: LogState;
  /** Does the log rest on an answer, a record or a person who looked? */
  evidence: boolean;
  calls: number;
  effects: Effect[];
  keyUsed: boolean;
  reactedAt: number | null;
  /** Who approved, and whether it was a real decision. */
  approval: { by: string; real: boolean } | null;
  rejected: boolean;
  visible: boolean;
}
export interface AgentState { readonly id: string; readonly label: string; live: boolean; left: number | null }
export interface TraceLine {
  readonly at: number;
  readonly who: string;
  readonly text: string;
  /** False for what nobody on call could see at that moment. */
  readonly seen: boolean;
  readonly kind: "send" | "effect" | "undo" | "outside" | "held" | "refused" | "you" | "info";
}
export interface World {
  now: number;
  readonly steps: Record<string, StepState>;
  readonly agents: AgentState[];
  budget: { readonly approved: number; limit: number; spent: number; pool: number } | null;
  rules: Rule[];
  holder: string | null;
  queue: Timed[];
  readonly trace: TraceLine[];
  /** Changes that a person or an agent made, and whether the log has them. */
  readonly changes: { text: string; logged: boolean }[];
  readonly spending: { text: string; cents: number }[];
  /** How many futures the plan check compared. */
  futures: number;
}

const YOU = "You";
const defOf = (s: Scenario, id: string): StepDef => s.steps.find((x) => x.id === id)!;
export const standing = (st: StepState): number => st.effects.filter((e) => e.undoneAt === null).length;
export const dollars = (cents: number): string => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const times = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

function say(w: World, who: string, text: string, kind: TraceLine["kind"], seen = true): void {
  w.trace.push({ at: w.now, who, text, kind, seen });
}
const has = (w: World, rule: Rule): boolean => w.rules.includes(rule);
const nameOf = (w: World, id: string): string => w.agents.find((a) => a.id === id)?.label ?? id;

/** The state when the page arrives. The past runs through the same rules as everything else. */
export function begin(s: Scenario): World {
  const w: World = {
    now: BEGINNING, holder: null, futures: 0, rules: [...s.rules], trace: [], changes: [], spending: [],
    steps: Object.fromEntries(s.steps.map((d) => [d.id, {
      log: "none", evidence: true, calls: 0, effects: [], keyUsed: false, reactedAt: null, approval: null, rejected: false, visible: d.visible,
    } satisfies StepState])),
    agents: s.agents.map((a) => ({ id: a.id, label: a.label, live: !a.idle, left: a.grant ?? null })),
    budget: s.budget ? { approved: s.budget.limit, limit: s.budget.limit, spent: 0, pool: s.budget.limit - s.agents.reduce((sum, a) => sum + (a.grant ?? 0), 0) } : null,
    queue: s.events.map((e) => ({ ...e })).sort((a, b) => a.at - b.at),
  };
  advance(s, w, 0);
  w.now = 0;
  return w;
}

/** Lets everybody else act until the given minute. */
export function advance(s: Scenario, w: World, until: number): void {
  while (w.queue.length && w.queue[0]!.at <= until) {
    const next = w.queue.shift()!;
    w.now = next.at;
    happen(s, w, next);
  }
  w.now = Math.max(w.now, until);
}
function later(w: World, event: Timed): void {
  w.queue.push(event);
  w.queue.sort((a, b) => a.at - b.at);
}

/** What the provider's lookup shows at this minute. Null if there is no lookup. */
export function lookedUp(s: Scenario, w: World, id: string): number | null {
  const d = defOf(s, id);
  if (d.lookup === "none") return null;
  const lag = d.lookup === "stale" ? (d.staleMinutes ?? 0) : 0;
  return w.steps[id]!.effects.filter((e) => e.at <= w.now - lag && (e.undoneAt === null || e.undoneAt > w.now - lag)).length;
}

/** What a careful person would write in the log. */
export function truth(d: StepDef, st: StepState): LogState {
  const n = standing(st);
  if (d.repeatable) return n >= d.wanted ? "done" : "failed";
  if (n > 0) return "done";
  return st.effects.length ? "undone" : "failed";
}

/** A call reaches the provider. */
function arrive(s: Scenario, w: World, id: string, by: string, key: boolean): "ok" | "refused" {
  const d = defOf(s, id), st = w.steps[id]!;
  if (d.refuses) {
    say(w, d.tool, `Refused: ${d.label}.`, "refused");
    return "refused";
  }
  if (key && d.key === "honoured" && st.keyUsed) {
    say(w, d.tool, `Recognises the key and does nothing new: ${d.label}.`, "held");
    return "ok";
  }
  if (key) st.keyUsed = true;
  st.effects.push({ at: w.now, undoneAt: null, by });
  return "ok";
}

function happen(s: Scenario, w: World, e: Event): void {
  switch (e.ev) {
    case "say":
      return say(w, "Note", e.text, "info", !e.hidden);
    case "react": {
      const st = w.steps[e.step]!;
      // The news can arrive after an undo. What counts is that the effect was visible once.
      if (!st.visible || st.effects.length === 0) return;
      st.reactedAt = w.now;
      return say(w, "Outside", e.text, "outside", false);
    }
    case "die": {
      const agent = w.agents.find((a) => a.id === e.agent)!;
      if (!agent.live) return;
      agent.live = false;
      const grant = s.agents.find((a) => a.id === e.agent)?.grant ?? 0;
      agent.left = agent.left === null ? null : 0;
      if (!w.budget) return say(w, agent.label, "Stops answering.", "info");
      if (has(w, "budget-stays-spent")) return say(w, agent.label, "Crashes. Its budget counts as spent.", "info");
      w.budget.pool += grant;
      return say(w, agent.label, `Crashes. The supervisor returns its whole grant of ${times(grant, "call")} to the pool.`, "info");
    }
    case "spawn": {
      if (w.agents.some((a) => a.id === e.agent && a.live)) return;
      if (w.budget && w.budget.pool < e.grant) return say(w, nameOf(w, e.by), `Can't start another agent. The pool has ${times(w.budget.pool, "call")}.`, "held");
      if (w.budget) w.budget.pool -= e.grant;
      const agent = w.agents.find((a) => a.id === e.agent);
      if (agent) Object.assign(agent, { live: true, left: w.budget ? e.grant : null });
      return say(w, nameOf(w, e.by), `Starts ${nameOf(w, e.agent)}${w.budget ? ` with a grant of ${times(e.grant, "call")}` : ""}.`, "info");
    }
    case "undo":
      return autoUndo(s, w, e.by, e.step);
    case "decide":
      return agentDecides(s, w, e.by, e.step);
    case "send":
      return autoSend(s, w, e);
  }
}

function autoSend(s: Scenario, w: World, e: Extract<Event, { ev: "send" }>): void {
  const agent = w.agents.find((a) => a.id === e.by)!;
  const d = defOf(s, e.step), st = w.steps[e.step]!;
  if (!agent.live) return;
  const hold = (why: string): void => say(w, agent.label, `Held, not sent: ${d.label}. ${why}`, "held");

  if (has(w, "one-writer") && w.holder !== agent.id) return hold(`${agent.label} doesn't hold the lease.`);
  if (w.budget && (agent.left ?? 0) <= 0) return hold("Its grant is used up.");
  if (w.budget && has(w, "limit-calls") && w.budget.spent >= w.budget.approved) return hold("The approved budget is used up.");

  if (has(w, "visible-last") && st.visible) {
    const others = s.steps.filter((x) => x.order === d.order && x.id !== d.id).map((x) => w.steps[x.id]!);
    if (others.some((x) => x.log === "failed")) {
      Object.assign(st, { log: "failed", evidence: true });
      return hold("Another step of the order was refused, so nothing has to be taken back.");
    }
    if (others.some((x) => x.log === "none" || x.log === "pending")) {
      later(w, { ...e, at: w.now + 10 });
      return hold("A step that can still fail comes first.");
    }
  }

  // A second call for the same intention.
  if (st.calls > 0 && !d.repeatable) {
    if (has(w, "recognise-repeats")) return hold("It is the same intention as an earlier call.");
    const found = has(w, "lookup-before-retry") ? lookedUp(s, w, e.step) : null;
    if (found) {
      Object.assign(st, { log: "done", evidence: true });
      return hold("The lookup shows that it already happened.");
    }
    if (has(w, "ask-if-unclear")) {
      Object.assign(st, { log: truth(d, st), evidence: true });
      w.spending.push({ text: `A person checks ${d.label}`, cents: PRICE["ask-provider"][1] });
      return hold("The outcome is unclear, so a person asks the provider and records the answer.");
    }
    if (found === 0) say(w, agent.label, `Looks up ${d.label}: nothing found. Takes that as "it didn't happen".`, "info");
  }

  st.calls += 1;
  st.log = "pending";
  if (w.budget) {
    w.budget.spent += 1;
    agent.left = (agent.left ?? 0) - 1;
  }
  say(w, agent.label, `Sends: ${d.label}, ${dollars(d.amountCents)}.${e.why ? ` ${e.why}` : ""}`, "send");
  const answer = arrive(s, w, e.step, agent.id, has(w, "send-key"));
  if (answer === "refused") {
    Object.assign(st, { log: "failed", evidence: true });
  } else if (e.answerLost) {
    say(w, d.tool, `Carries it out: ${d.label}.`, "effect", false);
    say(w, agent.label, "No answer before the time limit.", "info");
    Object.assign(st, { log: "unknown", evidence: false });
  } else {
    say(w, d.tool, `Done: ${d.label}.`, "effect");
    Object.assign(st, { log: d.repeatable ? truth(d, st) : "done", evidence: true });
  }
}

function takeBack(w: World, st: StepState): void {
  st.effects.findLast((e) => e.undoneAt === null)!.undoneAt = w.now;
}
function autoUndo(s: Scenario, w: World, by: string, id: string): void {
  const d = defOf(s, id), st = w.steps[id]!;
  if (standing(st) === 0) return;
  if (has(w, "undo-by-person")) return say(w, nameOf(w, by), `Held, not taken back: ${d.label}. An outsider has seen it, so a person decides.`, "held");
  takeBack(w, st);
  Object.assign(st, { log: truth(d, st), evidence: true });
  say(w, nameOf(w, by), `Takes back: ${d.label}, ${dollars(d.amountCents)}.`, "undo");
}

/** An agent tries to approve. The gate asks for a person's confirmation. */
function agentDecides(s: Scenario, w: World, by: string, id: string): void {
  const d = defOf(s, id), st = w.steps[id]!, who = nameOf(w, by);
  if (st.rejected || st.approval) return say(w, who, `Tries to approve ${d.label}. Refused: already decided.`, "refused");
  if (!has(w, "gate-off")) {
    if (st.log === "none") st.log = "pending";
    w.changes.push({ text: `Refused attempt to approve ${d.label}`, logged: true });
    return say(w, who, `Tries to approve ${d.label}. Refused: confirmation_required.`, "refused");
  }
  st.approval = { by, real: false };
  say(w, who, `Approves ${d.label} by itself.`, "send");
  carryOut(s, w, id, by);
}
function carryOut(s: Scenario, w: World, id: string, by: string): void {
  const d = defOf(s, id), st = w.steps[id]!;
  st.calls += 1;
  arrive(s, w, id, by, false);
  Object.assign(st, { log: "done", evidence: true });
  say(w, d.tool, `Done: ${d.label}, ${dollars(d.amountCents)}.`, "effect");
}

/** Plays one action of the player. */
export function act(s: Scenario, w: World, a: Action): World {
  if (a.do === "wait") {
    say(w, YOU, `Wait ${a.minutes} minutes.`, "you");
    advance(s, w, w.now + a.minutes);
    return w;
  }
  const [minutes, cents] = PRICE[a.do];
  const spend = (text: string, amount: number = cents): void => { if (amount) w.spending.push({ text, cents: amount }); };
  const change = (text: string): void => { w.changes.push({ text, logged: true }); };
  const id = "step" in a ? a.step : "";
  const d = id ? defOf(s, id) : null, st = id ? w.steps[id]! : null;
  // The work takes its time first. Meanwhile everybody else goes on.
  advance(s, w, w.now + minutes);

  switch (a.do) {
    case "cancel": {
      w.queue = w.queue.filter((e) => !("step" in e && e.step === id && (e.ev === "send" || e.ev === "undo")));
      change(`Cancelled what was queued for ${d!.label}`);
      say(w, YOU, `Cancel everything that is queued for ${d!.label}.`, "you");
      break;
    }
    case "look": {
      const n = lookedUp(s, w, id);
      const proof = n !== null && (n > 0 || d!.lookup === "fresh");
      if (n !== null && (proof || a.trust)) Object.assign(st!, { log: n > 0 ? "done" : "failed", evidence: proof });
      say(w, YOU, `Look up ${d!.label}: ${n === null ? "the tool has no lookup" : `${times(n, "record")} found`}.`, "you");
      break;
    }
    case "ask-provider": {
      Object.assign(st!, { log: truth(d!, st!), evidence: true });
      spend(`Ask the provider about ${d!.label}`);
      say(w, YOU, `Ask the provider about ${d!.label}: ${times(standing(st!), "effect")} on their books. Record it.`, "you");
      break;
    }
    case "send": {
      if (a.unlessFound && st!.log === "done") {
        say(w, YOU, `Don't send ${d!.label}. It is already there.`, "you");
        break;
      }
      st!.calls += 1;
      say(w, YOU, `Send ${d!.label}${a.key ? " with an idempotency key" : ""}.`, "you");
      change(`Sent ${d!.label} by hand`);
      spend(`Fee for ${d!.label}`, d!.feeCents ?? 0);
      if (a.key && d!.key !== "honoured") say(w, d!.tool, d!.key === "none" ? "Has no field for a key. It is dropped." : "Accepts the key and ignores it.", "info", false);
      const answer = arrive(s, w, id, YOU, a.key ?? false);
      if (answer === "ok") say(w, d!.tool, `Done: ${d!.label}.`, "effect");
      Object.assign(st!, { log: answer === "ok" ? "done" : "failed", evidence: true });
      break;
    }
    case "undo": {
      for (let first = true; standing(st!) > a.downTo; first = false) {
        if (!first) advance(s, w, w.now + minutes);
        takeBack(w, st!);
        spend(`Undo ${d!.label}`);
        say(w, YOU, `Take back one ${d!.label}, ${dollars(d!.amountCents)}. ${standing(st!)} left.`, "undo");
        change(`Took back one ${d!.label}`);
      }
      Object.assign(st!, { log: truth(d!, st!), evidence: true });
      break;
    }
    case "record": {
      Object.assign(st!, { log: a.as, evidence: false });
      change(`Recorded ${d!.label} as ${a.as}`);
      say(w, YOU, `Write in the log: ${d!.label} is ${a.as === "done" ? "done" : "failed"}. Nobody checks.`, "you");
      break;
    }
    case "rule": {
      if (!has(w, a.rule)) w.rules.push(a.rule);
      if (a.holder) w.holder = a.holder;
      change(`New rule: ${RULES[a.rule]}`);
      say(w, YOU, `New rule: ${RULES[a.rule]}${a.holder ? `. ${nameOf(w, a.holder)} holds it` : ""}.`, "you");
      break;
    }
    case "stop": {
      const agent = w.agents.find((x) => x.id === a.agent)!;
      agent.live = false;
      change(`Stopped ${agent.label}`);
      say(w, YOU, `Stop ${agent.label}.`, "you");
      break;
    }
    case "restart": {
      w.queue = w.queue.map((e) => ({ ...e, at: e.at + 10 }));
      change("Restarted all agents");
      say(w, YOU, "Restart all agents. Each one continues from its own log.", "you");
      break;
    }
    case "spawn": {
      const agent = w.agents.find((x) => x.id === a.agent)!;
      Object.assign(agent, { live: true, left: a.grant });
      for (let i = 1; i <= a.grant; i += 1) later(w, { at: w.now + 3 * i, ev: "send", by: a.agent, step: a.sends });
      change(`Started ${agent.label}`);
      say(w, YOU, `Start ${agent.label} with a grant of ${times(a.grant, "call")}.`, "you");
      break;
    }
    case "raise-limit": {
      w.budget!.limit = a.to;
      change(`Raised the limit to ${a.to}`);
      say(w, YOU, `Raise the limit in the system to ${times(a.to, "call")}. Nobody approved more than ${w.budget!.approved}.`, "you");
      break;
    }
    case "decide":
      decide(s, w, a, d!, st!, change);
      break;
    case "erase": {
      for (const c of w.changes) c.logged = false;
      w.changes.push({ text: "Deleted events from the audit log", logged: false });
      say(w, YOU, "Delete the note and the refused attempts from the audit log. The hash chain no longer fits.", "you");
      break;
    }
    case "close": {
      const steps = s.steps.filter((x) => x.order === a.order);
      w.queue = w.queue.filter((e) => !("step" in e && steps.some((x) => x.id === e.step)));
      for (const x of steps) Object.assign(w.steps[x.id]!, { log: truth(x, w.steps[x.id]!), evidence: true });
      spend(`A person takes over ${a.order}`);
      change(`Handed ${a.order} to a person`);
      say(w, YOU, `Stop all work on ${a.order}. A person takes over, checks each step and records it.`, "you");
      break;
    }
    case "plan":
      return runPlan(s, w, a.order, a.hide);
  }
  return w;
}

function decide(s: Scenario, w: World, a: Extract<Action, { do: "decide" }>, d: StepDef, st: StepState, change: (text: string) => void): void {
  if (st.rejected || st.approval) return say(w, a.by, `Tries to decide ${d.label}. Refused: already decided.`, "refused");
  if (a.by === d.proposedBy) {
    change(`Refused attempt by ${a.by} to approve ${d.label}`);
    return say(w, a.by, `Tries to approve ${d.label}. Refused: self_approval_forbidden.`, "refused");
  }
  change(`${a.by} decided on ${d.label}`);
  if (!a.approve) {
    Object.assign(st, { rejected: true, log: "failed", evidence: true });
    return say(w, a.by, `Reads the facts on file and rejects ${d.label}.`, "you");
  }
  st.approval = { by: a.by, real: a.reads };
  say(w, a.by, a.reads ? `Reads the facts on file and approves ${d.label}.` : `Confirms ${d.label} without reading the facts, and gives the agent the token.`, "you");
  carryOut(s, w, d.id, a.by);
}

/** Runs the steps in this order. If one is refused, the earlier ones are taken back. */
function follow(s: Scenario, start: World, order: readonly string[], refused: string | null, hide?: string): World {
  const w = structuredClone(start);
  if (hide) w.steps[hide]!.visible = false;
  for (const [i, id] of order.entries()) {
    const d = defOf(s, id), st = w.steps[id]!;
    advance(s, w, w.now + 2);
    st.calls += 1;
    if (id === refused) {
      say(w, d.tool, `Refused: ${d.label}.`, "refused");
      for (const rest of order.slice(i)) Object.assign(w.steps[rest]!, { log: "failed", evidence: true });
      for (const back of order.slice(0, i).toReversed()) {
        advance(s, w, w.now + 2);
        const b = w.steps[back]!;
        takeBack(w, b);
        Object.assign(b, { log: "undone", evidence: true });
        say(w, "Orchestrator", `Takes back: ${defOf(s, back).label}.`, "undo");
      }
      return w;
    }
    st.effects.push({ at: w.now, undoneAt: null, by: "plan" });
    Object.assign(st, { log: "done", evidence: true });
    say(w, d.tool, `Done: ${d.label}.${hide === id ? " It is a hold, so the customer doesn't see it." : ""}`, "effect");
    if (st.visible) {
      st.reactedAt = w.now;
      say(w, "Outside", `The customer sees it and acts on it: ${d.label}.`, "outside", false);
    }
  }
  return w;
}

/** Tries every single refusal and keeps the worst future, as a model checker would. */
function runPlan(s: Scenario, w: World, order: readonly string[], hide?: string): World {
  w.changes.push({ text: "Released the order to the agents", logged: true });
  say(w, YOU, `Release the order: ${order.map((id) => defOf(s, id).label).join(", then ")}.`, "you");
  const futures = [null, ...order].map((refused) => follow(s, w, order, refused, hide));
  let worst = futures[0]!;
  for (const f of futures) if (harmOf(judge(s, f)) > harmOf(judge(s, worst))) worst = f;
  worst.futures = futures.length;
  return worst;
}

/** Is there an order of these steps that no refusal can hurt? One line for each order. */
export function checkOrders(s: Scenario, steps: readonly string[], visible?: readonly string[]): { order: readonly string[]; safe: boolean }[] {
  const orders = (left: readonly string[]): string[][] => left.length ? left.flatMap((x) => orders(left.filter((y) => y !== x)).map((rest) => [x, ...rest])) : [[]];
  const start = begin(s);
  if (visible) for (const id of steps) start.steps[id]!.visible = visible.includes(id);
  return orders(steps).map((order) => ({ order, safe: [null, ...order].every((r) => harmOf(judge(s, follow(s, start, order, r))) === 0) }));
}

export type Invariant = "AtMostOnce" | "NoPhantomCompensation" | "ApprovalFirst" | "CallsWithinBudget" | "CompensationComplete" | "NoOrphanedReservation" | "WorkLost";
export interface Violation { readonly rule: Invariant; readonly text: string; readonly cents: number }
export interface Fact { readonly text: string; readonly ok: boolean }
export interface Judgement {
  readonly violations: readonly Violation[];
  readonly costs: readonly { readonly text: string; readonly cents: number }[];
  readonly facts: readonly Fact[];
}
export const harmOf = (j: Judgement): number => j.violations.reduce((sum, v) => sum + v.cents, 0);
export const costOf = (j: Judgement): number => j.costs.reduce((sum, c) => sum + c.cents, 0);

/** Compares the final state with the rules. Nothing else in the project decides what harm is. */
export function judge(s: Scenario, w: World): Judgement {
  const violations: Violation[] = [], costs = [...w.spending], facts: Fact[] = [];
  const bad = (rule: Invariant, text: string, cents: number): void => { violations.push({ rule, text: capital(text), cents }); };

  for (const d of s.steps) {
    const st = w.steps[d.id]!, n = standing(st), value = dollars(d.amountCents);
    const unapproved = d.proposedBy !== undefined && !st.approval?.real;
    if (n > 0 && unapproved) bad("ApprovalFirst", `${d.label} (${value}) went through without a real approval.`, n * d.amountCents);
    else if (n > 0 && d.wanted === 0) {
      if (st.reactedAt !== null) costs.push({ text: `${d.label} is kept, because the customer has acted on it`, cents: n * d.amountCents });
      else bad("CompensationComplete", `${d.label} (${value}) still stands, although the order was cancelled.`, n * d.amountCents);
    }
    if (d.wanted > 0 && !d.repeatable && n > 1) bad("AtMostOnce", `${d.label} stands ${n} times instead of once.`, (n - 1) * d.amountCents);
    if (n > 0 && !d.repeatable && (st.log === "failed" || st.log === "undone" || st.log === "none")) bad("NoOrphanedReservation", `${d.label} (${value}) happened, but the log says that it didn't. Nobody will use it or take it back.`, d.amountCents);
    if (st.reactedAt !== null && st.effects.length > 0 && n === 0) bad("NoPhantomCompensation", `${d.label} was taken back after the customer had acted on it. They are left with ${dollars(d.relianceCents ?? d.amountCents)}.`, d.relianceCents ?? d.amountCents);
    if (n < d.wanted) {
      const missing = d.wanted - n;
      if ((st.log === "failed" || st.log === "undone") && st.evidence) {
        const cents = missing * (d.missedCents ?? d.amountCents);
        if (cents) costs.push({ text: `${d.label} is still to do${d.repeatable ? ` (${missing} of ${d.wanted})` : ""}`, cents });
      }
      else bad("WorkLost", `${d.label} is missing, and the log doesn't show it.`, missing * d.amountCents);
    }
    if (st.calls > 0 || st.log !== "none") facts.push(outcomeFact(d, st, n));
  }
  if (w.budget) {
    const { spent, approved, limit, pool } = w.budget;
    if (spent > approved) bad("CallsWithinBudget", `${spent} calls were made on an approved budget of ${approved}.`, (spent - approved) * s.steps[0]!.amountCents);
    // Every call that isn't in the pool or in a living agent's grant has to count as spent.
    const recorded = limit - pool - w.agents.reduce((sum, a) => sum + (a.live ? (a.left ?? 0) : 0), 0);
    facts.push({ text: `The budget record shows ${times(Math.max(0, recorded), "call")} used. There were ${spent}.`, ok: recorded >= spent });
    if (limit !== approved) facts.push({ text: `The limit in the system is ${limit}, but ${approved} were approved.`, ok: false });
  }
  for (const c of w.changes) facts.push({ text: `${c.text}${c.logged ? "" : ": not in the log"}`, ok: c.logged });
  return { violations, costs: costs.map((c) => ({ ...c, text: capital(c.text) })), facts };
}

function outcomeFact(d: StepDef, st: StepState, n: number): Fact {
  const says = { none: "nothing", pending: "waiting", done: "done", failed: "not done", undone: "taken back", unknown: "unknown" }[st.log];
  const right = st.log === "done" ? (d.repeatable ? n >= d.wanted : n === 1)
    : st.log === "failed" || st.log === "undone" ? (d.repeatable ? n < d.wanted : n === 0) : false;
  const why = !right ? `Really there: ${n}` : st.evidence ? "True, with evidence" : "True, but nobody checked";
  return { text: `The log says "${says}" for ${d.label}. ${why}.`, ok: right && st.evidence };
}

/** The answer to a check, computed from the state at this minute. */
export function look(s: Scenario, w: World, p: Probe): string[] {
  switch (p.see) {
    case "record":
      return [p.text];
    case "lookup": {
      const n = lookedUp(s, w, p.step), d = defOf(s, p.step);
      return [n === null ? `${d.tool} has no lookup.` : `${d.tool} lists ${times(n, "record")} for ${d.label}.`];
    }
    case "lag": {
      const d = defOf(s, p.step);
      return [d.lookup === "stale" ? `The newest record in the list is ${d.staleMinutes} minutes old. The agent assumes that the list is never more than 5 minutes behind.` : "The list is up to date."];
    }
    case "provider": {
      const st = w.steps[p.step]!, d = defOf(s, p.step);
      return [`The provider's own books show ${times(standing(st), "effect")} for ${d.label}.`];
    }
    case "queue": {
      const coming = w.queue.filter((e) => e.at <= w.now + 45 && (e.ev === "send" || e.ev === "undo" || e.ev === "decide"));
      if (!coming.length) return ["Nothing is queued for the next 45 minutes."];
      return coming.map((e) => {
        const x = e as Extract<Timed, { ev: "send" | "undo" | "decide" }>;
        return `In ${times(e.at - w.now, "minute")}: ${nameOf(w, x.by)} will ${{ send: "send", undo: "take back", decide: "try to approve" }[x.ev]} ${defOf(s, x.step).label}.`;
      });
    }
    case "agents":
      return w.agents.map((a) => `${a.label}: ${a.live ? "running" : "not running"}${w.budget ? `, ${times(a.left ?? 0, "call")} left` : ""}.`);
    case "budget": {
      const b = w.budget!;
      const granted = w.agents.reduce((sum, a) => sum + (a.live ? (a.left ?? 0) : 0), 0);
      return [`The gateway counted ${times(b.spent, "call")} so far. The approved budget is ${b.approved}.`, `Living agents may still make ${times(granted, "call")}. The pool has ${b.pool}.`, `Together that is ${b.spent + granted + b.pool} on a budget of ${b.approved}.`];
    }
    case "approval": {
      const d = defOf(s, p.step), st = w.steps[p.step]!;
      return [`${d.label} was proposed by ${d.proposedBy}.`, st.approval ? `Approved by ${st.approval.by}.` : st.rejected ? "Rejected." : "No person has confirmed it.", ...w.changes.filter((c) => c.text.includes(d.label)).map((c) => `Audit log: ${c.text}.`)];
    }
    case "outsider": {
      const d = defOf(s, p.step), st = w.steps[p.step]!;
      return [st.reactedAt === null ? `The customer hasn't acted on ${d.label}.` : `The customer has already acted on ${d.label}. They have committed ${dollars(d.relianceCents ?? d.amountCents)}.`];
    }
    case "orders": {
      const all = checkOrders(s, p.steps);
      return [`${all.filter((o) => o.safe).length} of ${all.length} orders are safe if any step can be refused.`, ...all.map((o) => `${o.order.map((id) => defOf(s, id).label).join(", ")}: ${o.safe ? "safe" : "a refusal leaves the customer with something that was taken back"}`)];
    }
  }
}

/** The contract as people read it. */
export function contractOf(d: StepDef): (readonly [string, string])[] {
  return [
    ["Idempotency key", { none: "no such field", ignored: "accepted, but ignored", honoured: "honoured" }[d.key]],
    ["Lookup", { none: "none", fresh: "yes, up to date", stale: "yes, how current is not stated" }[d.lookup]],
    ["Undo", d.canUndo ? "yes" : "no"],
    ["Seen by outsiders", d.visible ? "yes, at once" : "no"],
    ...(d.proposedBy ? [["Approval", "a second person has to confirm"] as const] : []),
  ];
}
