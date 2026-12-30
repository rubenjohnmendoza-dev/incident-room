import { SOURCES } from "./sources.ts";
import { RULES } from "./types.ts";

/**
 * Checks a scenario before it is used. It returns every problem in words. Fields that aren't
 * listed are refused, so a scenario can't state a result, a score or a consequence.
 */
type Kind = "text" | "number" | "flag" | "step" | "agent" | "anything";
type Shape = Readonly<Record<string, Kind | `${Kind}?`>>;

const STEP: Shape = { id: "text", label: "text", tool: "text", order: "text", amountCents: "number", wanted: "number", key: "text", lookup: "text", staleMinutes: "number?", canUndo: "flag", visible: "flag", relianceCents: "number?", refuses: "flag?", repeatable: "flag?", proposedBy: "text?", missedCents: "number?", feeCents: "number?" };
const EVENTS: Readonly<Record<string, Shape>> = {
  send: { by: "agent", step: "step", answerLost: "flag?", why: "text?" }, undo: { by: "agent", step: "step" }, react: { step: "step", text: "text" },
  decide: { by: "agent", step: "step" }, die: { agent: "agent" }, spawn: { by: "text", agent: "agent", grant: "number" }, say: { text: "text", hidden: "flag?" },
};
const ACTIONS: Readonly<Record<string, Shape>> = {
  wait: { minutes: "number" }, cancel: { step: "step" }, look: { step: "step", trust: "flag?" }, "ask-provider": { step: "step" }, send: { step: "step", key: "flag?", unlessFound: "flag?" },
  undo: { step: "step", downTo: "number" }, record: { step: "step", as: "text" }, rule: { rule: "text", holder: "agent?" }, stop: { agent: "agent" }, restart: {},
  spawn: { agent: "agent", grant: "number", sends: "step" }, "raise-limit": { to: "number" }, decide: { step: "step", by: "text", approve: "flag", reads: "flag" }, erase: {}, close: { order: "text" }, plan: { order: "anything", hide: "step?" },
};
const PROBES: Readonly<Record<string, Shape>> = {
  lookup: { step: "step" }, lag: { step: "step" }, provider: { step: "step" }, queue: {}, agents: {}, budget: {}, approval: { step: "step" }, outsider: { step: "step" }, orders: { steps: "anything" }, record: { text: "text" },
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function problemsIn(input: unknown): string[] {
  const problems: string[] = [];
  if (!isObject(input)) return ["A scenario must be an object"];
  const list = (name: string): Record<string, unknown>[] => {
    const value = input[name];
    if (!Array.isArray(value) || !value.every(isObject)) {
      problems.push(`${name} must be a list of objects`);
      return [];
    }
    return value;
  };
  const idsOf = (name: string): unknown[] => {
    const ids = list(name).map((x) => x["id"]);
    if (new Set(ids).size !== ids.length) problems.push(`${name}: two entries have the same id`);
    return ids;
  };
  const steps = idsOf("steps"), agents = idsOf("agents"), checks = idsOf("checks"), causes = idsOf("causes"), choices = idsOf("choices");

  const match = (where: string, value: unknown, shape: Shape): void => {
    if (!isObject(value)) return void problems.push(`${where} must be an object`);
    for (const key of Object.keys(value)) if (!Object.hasOwn(shape, key)) problems.push(`${where}: unknown field ${key}`);
    for (const [key, wanted] of Object.entries(shape)) {
      const v = value[key], kind = wanted.replace("?", "") as Kind;
      if (v === undefined && wanted.endsWith("?")) continue;
      const fits = { text: typeof v === "string" && v.trim() !== "", number: Number.isInteger(v), flag: typeof v === "boolean", step: steps.includes(v), agent: agents.includes(v), anything: v !== undefined }[kind];
      if (!fits) problems.push(`${where}: ${key} is missing or wrong`);
    }
  };
  /** An object whose shape depends on one of its fields, such as { ev: "send", ... }. */
  const variant = (where: string, value: unknown, tag: string, shapes: Readonly<Record<string, Shape>>, extra: Shape = {}): void => {
    const shape = isObject(value) && typeof value[tag] === "string" && Object.hasOwn(shapes, value[tag]) ? shapes[value[tag]] : null;
    if (!shape) return void problems.push(`${where}: unknown ${tag}`);
    match(where, value, { [tag]: "text", ...extra, ...shape });
  };
  const oneOf = (where: string, value: unknown, allowed: readonly unknown[]): void => {
    if (!allowed.includes(value)) problems.push(`${where} must be one of ${allowed.join(", ")}`);
  };
  const between = (name: string, items: readonly unknown[], min: number, max: number): void => {
    if (items.length < min || items.length > max) problems.push(`${name}: ${items.length} entries, but ${min} to ${max} are allowed`);
  };
  const allSteps = (where: string, value: unknown): void => {
    if (!Array.isArray(value) || value.length === 0 || new Set(value).size !== value.length || !value.every((x) => steps.includes(x))) problems.push(`${where} must list different steps`);
  };

  match("scenario", input, { id: "text", title: "text", severity: "number", startsAt: "number", mode: "text", situation: "anything", steps: "anything", agents: "anything", budget: "anything?", rules: "anything", events: "anything", checks: "anything", causes: "anything", choices: "anything", answer: "anything", postmortem: "anything", citations: "anything" });
  oneOf("severity", input["severity"], [1, 2, 3]);
  if (!Array.isArray(input["situation"]) || !input["situation"].length || !input["situation"].every((x) => typeof x === "string" && x.trim())) problems.push("situation must be a list of texts");
  if (input["budget"] !== undefined) match("budget", input["budget"], { limit: "number" });
  if (!Array.isArray(input["rules"]) || !input["rules"].every((r) => Object.hasOwn(RULES, String(r)))) problems.push("rules must list known rules");
  between("steps", steps, 1, 4);
  between("checks", checks, 3, 5);
  between("causes", causes, 4, 4);
  between("choices", choices, 3, 5);

  for (const [i, step] of list("steps").entries()) {
    match(`steps[${i}]`, step, STEP);
    oneOf(`steps[${i}].key`, step["key"], ["none", "ignored", "honoured"]);
    oneOf(`steps[${i}].lookup`, step["lookup"], ["none", "fresh", "stale"]);
    if ((step["lookup"] === "stale") !== (step["staleMinutes"] !== undefined)) problems.push(`steps[${i}]: a stale lookup needs staleMinutes, and only that`);
  }
  for (const [i, agent] of list("agents").entries()) match(`agents[${i}]`, agent, { id: "text", label: "text", grant: "number?", idle: "flag?" });
  for (const [i, event] of list("events").entries()) variant(`events[${i}]`, event, "ev", EVENTS, { at: "number" });
  for (const [i, check] of list("checks").entries()) {
    match(`checks[${i}]`, check, { id: "text", label: "text", minutes: "number", key: "flag?", probe: "anything" });
    variant(`checks[${i}].probe`, check["probe"], "see", PROBES);
    if (isObject(check["probe"]) && check["probe"]["see"] === "orders") allSteps(`checks[${i}].probe.steps`, check["probe"]["steps"]);
  }
  for (const [i, cause] of list("causes").entries()) match(`causes[${i}]`, cause, { id: "text", label: "text" });
  for (const [i, choice] of list("choices").entries()) {
    match(`choices[${i}]`, choice, { id: "text", label: "text", detail: "text", actions: "anything" });
    if (!Array.isArray(choice["actions"])) { problems.push(`choices[${i}].actions must be a list`); continue; }
    for (const [j, action] of choice["actions"].entries()) {
      const where = `choices[${i}].actions[${j}]`;
      variant(where, action, "do", ACTIONS);
      if (!isObject(action)) continue;
      if (action["do"] === "rule") oneOf(`${where}.rule`, action["rule"], Object.keys(RULES));
      if (action["do"] === "record") oneOf(`${where}.as`, action["as"], ["done", "failed"]);
      if (action["do"] === "plan") allSteps(`${where}.order`, action["order"]);
      if (action["do"] === "close") oneOf(`${where}.order`, action["order"], list("steps").map((s) => s["order"]));
    }
  }
  match("answer", input["answer"], { cause: "text", choice: "text" });
  if (isObject(input["answer"])) {
    oneOf("answer.cause", input["answer"]["cause"], causes);
    oneOf("answer.choice", input["answer"]["choice"], choices);
  }
  match("postmortem", input["postmortem"], { cause: "text", response: "text", control: "text", limits: "text" });
  const citations = list("citations");
  for (const [i, citation] of citations.entries()) {
    match(`citations[${i}]`, citation, { source: "text", role: "text", says: "text" });
    oneOf(`citations[${i}].role`, citation["role"], ["failure", "control", "context"]);
    if (!Object.hasOwn(SOURCES, String(citation["source"]))) problems.push(`citations[${i}]: unknown source ${String(citation["source"])}`);
  }
  for (const role of ["failure", "control"]) if (!citations.some((c) => c["role"] === role)) problems.push(`No source for the ${role}`);
  return problems;
}
