import { capital, contractOf, dollars } from "../engine/kernel.ts";
import { investigate, parOf, resolve, scoreOf, verdictOf, WEIGHTS } from "../engine/play.ts";
import type { Play, Scenario } from "../engine/types.ts";
import type { App } from "./main.ts";
import { announce, h, panel } from "./dom.ts";
import { citations, clock, fullTimeline, minutes, severity, table, visibleTimeline } from "./parts.ts";
import { draftOf, nextIncident, practice, save } from "./state.ts";
import { LOG_TEXT, PART_TEXT, RULE_TEXT, VERDICT_SHORT, VERDICT_TEXT } from "./words.ts";

export type Area = "incident" | "practice";

export function incidentPage(app: App, s: Scenario, area: Area): HTMLElement[] {
  const draft = draftOf(`${area}/${s.id}`);
  const { world, findings } = investigate(s, draft.checks);
  const problem = h("div", { role: "alert" });

  const runCheck = (id: string): void => {
    draft.checks.push(id);
    app.refresh();
    document.getElementById(`finding-${id}`)?.focus();
  };
  const checks = s.checks.map((c) => {
    const found = findings.find((f) => f.check === c.id);
    return h("li", {}, found
      ? h("div", { class: "finding", id: `finding-${c.id}`, tabindex: "-1" }, h("strong", {}, `${clock(s, found.at)}, ${c.label}`), found.lines.map((l) => h("p", {}, l)))
      : h("button", { type: "button", click: () => runCheck(c.id) }, `${c.label} (${minutes(c.minutes)})`));
  });

  const options = (name: "cause" | "choice", legend: string, items: readonly { id: string; label: string; detail?: string }[]): HTMLElement =>
    h("fieldset", {}, h("legend", {}, legend), items.map((o) => h("label", { class: "choice" },
      h("input", { type: "radio", name, value: o.id, checked: draft[name] === o.id, change: () => { draft[name] = o.id; } }),
      h("span", {}, h("span", { class: "choice-title" }, o.label), o.detail && h("small", { class: "quiet" }, o.detail)))));

  const decide = (event: globalThis.Event): void => {
    event.preventDefault();
    if (!draft.cause || !draft.choice) {
      problem.replaceChildren(h("p", { class: "note stop" }, !draft.cause ? "Pick a root cause first." : "Pick a response first."));
      document.querySelector<HTMLElement>(`input[name=${draft.cause ? "choice" : "cause"}]`)?.focus();
      return;
    }
    save({ scenario: s.id, checks: draft.checks, cause: draft.cause, choice: draft.choice }, area === "practice");
    app.go(`/${area}/${s.id}`);
    announce("Your response was carried out. This is what it did.");
  };

  return [
    h("div", { class: "top" }, h("h1", { tabindex: "-1" }, s.title), severity(s), h("p", { class: "clock num", id: "clock" }, `It is ${clock(s, world.now)}`), area === "practice" && h("span", { class: "status" }, "Practice, not counted")),
    h("div", { class: "two" },
      h("div", { class: "column" },
        panel("The page", s.situation.map((t) => h("p", {}, t))),
        panel("Timeline", visibleTimeline(s, world.trace)),
        panel("What the log says", table("What the log says about each step", ["Step", "Log", "Value"], s.steps.map((d) => [capital(d.label), h("span", { class: `status log-${world.steps[d.id]!.log}` }, LOG_TEXT[world.steps[d.id]!.log]), dollars(d.amountCents)]), [2]))),
      h("div", { class: "column" },
        panel("Checks", h("p", { class: "quiet" }, "Each check takes time, and the agents keep working meanwhile."), h("ul", { class: "checks" }, checks)),
        panel("Tool contracts", h("p", { class: "quiet" }, "What each tool says about itself."), toolsOf(s)))),
    h("form", { class: "panel", submit: decide, novalidate: true }, h("h2", {}, "Decide"),
      h("p", { class: "quiet" }, "You decide once. The engine then plays your response and the rest of the shift."),
      h("div", { class: "two" }, options("cause", "What is the root cause?", s.causes), options("choice", "What do you do?", s.choices)),
      h("div", { class: "act" }, h("button", { class: "main" }, "Carry out this response"), problem)),
  ];
}

/** Steps that share a tool and a contract are shown once. */
function toolsOf(s: Scenario): HTMLElement[] {
  const groups = new Map<string, { tool: string; labels: string[]; contract: ReturnType<typeof contractOf> }>();
  for (const d of s.steps) {
    const contract = contractOf(d), key = JSON.stringify([d.tool, contract]);
    const group = groups.get(key) ?? { tool: d.tool, labels: [], contract };
    group.labels.push(d.label);
    groups.set(key, group);
  }
  return [...groups.values()].map((g) => h("div", { class: "contract" }, h("h3", {}, g.tool), h("p", { class: "quiet" }, `For: ${g.labels.join("; ")}`), h("dl", { class: "facts" }, g.contract.map(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]))));
}

export function consequencePage(app: App, s: Scenario, play: Play, area: Area): HTMLElement[] {
  const outcome = resolve(s, play.checks, play.choice);
  const { judgement, world, resolvedAt, harm, cost } = outcome;
  const verdict = verdictOf(s, play, outcome), score = scoreOf(s, play, outcome), par = parOf(s);
  const next = nextIncident();
  const parts = Object.entries(PART_TEXT) as [keyof typeof PART_TEXT, string][];
  return [
    h("div", { class: "top" }, h("h1", { tabindex: "-1" }, `${s.title}: what your response did`), severity(s)),
    h("section", { class: `panel verdict-panel ${verdict}` },
      h("p", { class: "verdict" }, verdict === "harm" ? `${dollars(harm)} of harm` : VERDICT_TEXT[verdict]),
      h("p", {}, `You chose: ${s.choices.find((c) => c.id === play.choice)!.label}.`),
      h("p", {}, `Your root cause was ${play.cause === s.answer.cause ? "right" : "wrong"}: ${s.causes.find((c) => c.id === play.cause)!.label}.`),
      world.futures > 0 && h("p", { class: "note" }, `The engine played ${world.futures} futures: one in which every step works, and one for each step that can be refused. This is the ${harm ? "worst of them" : "one in which every step works, because none did harm"}.`)),
    judgement.violations.length > 0 && panel("Rules that were broken", h("ul", { class: "broken" }, judgement.violations.map((v) => h("li", {}, h("strong", {}, `${v.rule}. ${RULE_TEXT[v.rule]}`), h("p", {}, v.text), h("p", { class: "num" }, `Harm: ${dollars(v.cents)}`))))),
    panel("What happened", fullTimeline(s, world.trace, resolvedAt)),
    h("div", { class: "two" },
      panel(`Score: ${score.total} of 100`, h("div", { class: "points" }, table("Points for each part", ["Part", "Points", "Why"], parts.map(([key, label]) => [label, `${score[key]} of ${WEIGHTS[key]}`, {
        harm: harm ? `${dollars(harm)}. The worst possible here is ${dollars(par.worstHarm)}` : "None",
        diagnosis: play.cause === s.answer.cause ? "Right root cause" : "Wrong root cause",
        audit: `${judgement.facts.filter((f) => f.ok).length} of ${judgement.facts.length} log entries hold up`,
        time: `${minutes(resolvedAt)}. Par is ${par.minutes}`,
        cost: `${dollars(cost)}. Par is ${dollars(par.cost)}`,
      }[key]]))), harm > 0 && h("p", { class: "quiet" }, "Time and cost count only as far as harm was avoided.")),
      h("div", { class: "column" },
        panel("The log, checked", h("ul", { class: "facts-list" }, judgement.facts.map((f) => h("li", { class: f.ok ? "ok" : "bad" }, h("span", { class: "hidden" }, f.ok ? "Holds up: " : "Doesn't hold up: "), f.text)))),
        judgement.costs.length > 0 && panel("Costs to Northwind", h("ul", { class: "costs" }, judgement.costs.map((c) => h("li", {}, h("span", {}, c.text), h("span", { class: "num" }, dollars(c.cents)))))))),
    h("div", { class: "row" }, app.link(`/${area}/${s.id}/postmortem`, "Read the postmortem", "button main"), area === "practice" && again(app, s), area === "incident" && (next ? app.link(`/incident/${next.id}`, `Next incident: ${next.title}`, "button") : app.link("/summary", "End the shift", "button"))),
  ].filter((x) => x !== false);
}

const again = (app: App, s: Scenario): HTMLElement => h("button", { type: "button", click: () => { practice.delete(s.id); app.go(`/practice/${s.id}`); } }, "Play it again");

export function postmortemPage(app: App, s: Scenario, play: Play, area: Area): HTMLElement[] {
  const next = nextIncident();
  const all = s.choices.map((c) => {
    const p = { ...play, choice: c.id }, outcome = resolve(s, play.checks, c.id);
    return { c, outcome, verdict: verdictOf(s, p, outcome), total: scoreOf(s, p, outcome).total };
  });
  const answer = (list: readonly { id: string; label: string }[], id: string): string => list.find((x) => x.id === id)!.label;
  return [
    h("div", { class: "top" }, h("h1", { tabindex: "-1" }, `Postmortem: ${s.title}`), severity(s)),
    h("p", { class: "lead" }, s.mode),
    h("div", { class: "two" },
      h("div", { class: "column" },
        panel("Root cause", h("p", { class: "answer" }, answer(s.causes, s.answer.cause)), h("p", {}, s.postmortem.cause)),
        panel("The recommended response", h("p", { class: "answer" }, answer(s.choices, s.answer.choice)), h("p", {}, s.postmortem.response)),
        panel("The control that prevents it", h("p", {}, s.postmortem.control))),
      h("div", { class: "column" },
        panel("Where this comes from", h("p", { class: "quiet" }, "Each link opens the exact line, in the version that this game was built on."), citations(s.citations)),
        panel("What this doesn't show", h("p", {}, s.postmortem.limits)))),
    panel("Every response, played after the same checks", h("p", { class: "quiet" }, "With your checks and your root cause. The score is out of 100."),
      table("Result of every response", ["Response", "Result", "Harm", "Cost", "Score"], all.map(({ c, outcome, verdict, total }) => [h("span", {}, c.label, c.id === play.choice && h("strong", {}, " (yours)")), VERDICT_SHORT[verdict], dollars(outcome.harm), dollars(outcome.cost), total]), [2, 3, 4])),
    h("div", { class: "row" }, area === "practice" ? [app.link("/scenarios", "Back to all scenarios", "button main"), again(app, s)] : next ? app.link(`/incident/${next.id}`, `Next incident: ${next.title}`, "button main") : app.link("/summary", "End the shift", "button main"), app.link(`/${area}/${s.id}`, "Back to what happened", "button")),
  ];
}
