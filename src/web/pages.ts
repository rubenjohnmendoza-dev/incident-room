import { decode, encode } from "../engine/code.ts";
import { dollars } from "../engine/kernel.ts";
import { resolve, scoreOf, verdictOf, WEIGHTS } from "../engine/play.ts";
import { SCENARIOS, scenarioOf } from "../engine/scenarios/index.ts";
import type { Play } from "../engine/types.ts";
import type { App } from "./main.ts";
import { announce, h, panel } from "./dom.ts";
import { citations, clock, severity, table } from "./parts.ts";
import { forget, nextIncident, playedInShift, shiftPlays, totalOf } from "./state.ts";
import { RULE_TEXT, VERDICT_SHORT } from "./words.ts";

export function briefingPage(app: App): HTMLElement[] {
  const next = nextIncident(), count = shiftPlays().length;
  return [
    h("div", { class: "hero" },
      h("div", { class: "column" },
        h("h1", { tabindex: "-1" }, "You are on call for the AI agents tonight"),
        h("p", { class: "lead" }, "Northwind Freight lets agents book trucks, charge cards and pay carriers. Eight times tonight, something goes wrong. You read the trace, find the cause and choose what to do."),
        h("p", {}, "No consequence is written in advance. An engine plays your response and the rest of the night, and shows who was harmed. Each incident comes from a failure that I found or left open in one of three earlier projects, with a link to the exact line."),
        h("div", { class: "row" }, next ? app.link(`/incident/${next.id}`, count ? `Continue with ${next.title}` : "Start the shift", "button main") : app.link("/summary", "See your shift summary", "button main"), app.link("/scenarios", "Practise a single incident", "button")),
        h("p", { class: "quiet" }, "There is no account. Your choices stay in this browser, and you can stop and continue later.")),
      h("section", { class: "panel" }, h("h2", {}, "Tonight's pages"), h("ol", { class: "board" }, SCENARIOS.map((s) => h("li", {}, h("span", { class: "num when" }, clock(s, 0)), h("span", {}, s.title), severity(s)))))),
    h("div", { class: "two" },
      panel("How an incident works", h("ol", { class: "steps" },
        h("li", {}, h("strong", {}, "Read"), " the page, the timeline and the tool contracts."),
        h("li", {}, h("strong", {}, "Check."), " Each check takes minutes. The agents don't wait for you."),
        h("li", {}, h("strong", {}, "Decide"), " on one root cause and one response. You can't take it back."),
        h("li", {}, h("strong", {}, "See what happened,"), " including what nobody could see at the time."))),
      panel("How the score works", ...scoring())),
  ];
}
function scoring(): HTMLElement[] {
  return [
    table("Points for each incident", ["Part", "Points", "Rule"], [
      ["Harm avoided", WEIGHTS.harm, "Share of the worst harm that is possible in this incident"],
      ["Diagnosis", WEIGHTS.diagnosis, "The right root cause, or nothing"],
      ["Audit", WEIGHTS.audit, "10 less for each log entry that is missing, false or a guess"],
      ["Time", WEIGHTS.time, "1 less for every 3 minutes over par"],
      ["Cost", WEIGHTS.cost, "1 less for every $50 over par"],
    ]),
    h("p", {}, "Par includes the checks that are worth doing. Time and cost count only as far as harm was avoided, so a fast disaster earns nothing for being fast."),
  ];
}

function rows(app: App, plays: readonly Play[], linked: boolean): HTMLElement {
  return table("Result of each incident", ["Incident", "Response", "Result", "Harm", "Score"], plays.map((p) => {
    const s = scenarioOf(p.scenario)!, outcome = resolve(s, p.checks, p.choice), verdict = verdictOf(s, p, outcome);
    return [linked ? app.link(`/incident/${s.id}`, s.title) : s.title, s.choices.find((c) => c.id === p.choice)!.label, h("span", { class: `status v-${verdict}` }, VERDICT_SHORT[verdict]), dollars(outcome.harm), scoreOf(s, p, outcome).total];
  }), [3, 4]);
}
function facts(plays: readonly Play[]): { total: number; clean: number; harm: number; causes: number } {
  const harms = plays.map((p) => resolve(scenarioOf(p.scenario)!, p.checks, p.choice).harm);
  return { total: totalOf(plays), clean: harms.filter((x) => x === 0).length, harm: harms.reduce((a, b) => a + b, 0), causes: plays.filter((p) => p.cause === scenarioOf(p.scenario)!.answer.cause).length };
}
const headline = (plays: readonly Play[]): HTMLElement => {
  const f = facts(plays);
  return h("section", { class: "panel card" }, h("p", { class: "verdict num" }, `${f.total} of ${SCENARIOS.length * 100} points`), h("p", {}, `${f.clean} of ${plays.length} incidents without harm. ${dollars(f.harm)} of harm in total. ${f.causes} of ${plays.length} root causes right.`));
};

export function summaryPage(app: App): HTMLElement[] {
  const plays = SCENARIOS.flatMap((s) => playedInShift(s.id) ?? []), next = nextIncident();
  if (next) {
    return [h("h1", { tabindex: "-1" }, "The shift isn't over"), h("p", {}, `${plays.length} of ${SCENARIOS.length} incidents are done.`), h("div", { class: "row" }, app.link(`/incident/${next.id}`, `Go to ${next.title}`, "button main")), plays.length > 0 && panel("So far", rows(app, plays, true))].filter((x) => x !== false);
  }
  const f = facts(plays), link = `${location.origin}/result/${encode(plays)}`;
  const text = [`Incident Room: ${f.total} of ${SCENARIOS.length * 100} points`, `${f.clean} of ${plays.length} AI agent incidents without harm, ${f.causes} of ${plays.length} root causes right`, `Recomputed from my choices: ${link}`, "A simulation. All incidents are invented."].join("\n");
  const box = h("textarea", { id: "card", readonly: true, rows: 6 });
  box.value = text;
  const copy = h("button", { type: "button", class: "main" }, "Copy the result");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "Copied";
      announce("The result was copied.");
    } catch {
      box.select();
      announce("Copying isn't allowed here. The text is selected, so you can copy it with the keyboard.");
    }
  });
  return [
    h("h1", { tabindex: "-1" }, "End of shift"), headline(plays), panel("Incident by incident", rows(app, plays, true)),
    panel("Your result card", h("p", {}, "The link holds your choices, not your score. Whoever opens it sees the score computed again. There is nothing about you in it."), h("label", { for: "card" }, "Text to share"), box, h("div", { class: "row" }, copy, app.link(`/result/${encode(plays)}`, "Open the shared view", "button"))),
    h("div", { class: "act" }, h("button", { type: "button", class: "stop", click: () => { forget(); app.go("/"); announce("Your shift was deleted from this browser."); } }, "Delete this shift and start again")),
  ];
}

export function resultPage(app: App, code: string): HTMLElement[] {
  const plays = decode(code);
  if (!plays) return [h("h1", { tabindex: "-1" }, "This result link doesn't work"), h("p", {}, "It was cut off or changed, or it belongs to an older version of the rules."), h("div", { class: "row" }, app.link("/", "Go to the briefing", "button main"))];
  return [
    h("h1", { tabindex: "-1" }, "A shared result"), h("p", { class: "lead" }, "Someone shared their choices with you. Your browser has just computed this score from them."), headline(plays),
    panel("Incident by incident", h("p", { class: "quiet" }, "This list gives away answers. It doesn't show who played."), h("details", {}, h("summary", {}, "Show the choices"), rows(app, plays, false))),
    h("div", { class: "row" }, app.link("/", "Play the shift yourself", "button main")),
  ];
}

export function scenariosPage(app: App): HTMLElement[] {
  return [
    h("h1", { tabindex: "-1" }, "All scenarios"),
    h("p", { class: "lead" }, "Play any incident as often as you like. Practice isn't counted in your shift."),
    h("div", { class: "index" }, SCENARIOS.map((s) => h("section", { class: "panel" },
      h("div", { class: "top" }, h("h2", {}, s.title), severity(s)), h("p", {}, s.situation[0]!),
      h("div", { class: "row" }, app.link(`/practice/${s.id}`, `Practise ${s.title}`, "button")),
      h("details", {}, h("summary", {}, `Sources for ${s.title} (gives away the cause)`), h("p", {}, s.mode), citations(s.citations))))),
    panel("The rules that decide what counts as harm", h("p", {}, "Most names come from the formal model of an earlier project. The game checks them on one final state. That is far weaker than model checking."), h("dl", { class: "facts" }, Object.entries(RULE_TEXT).map(([name, text]) => [h("dt", {}, name), h("dd", {}, text)]))),
  ];
}
