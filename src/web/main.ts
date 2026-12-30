import { SCENARIOS, scenarioOf } from "../engine/scenarios/index.ts";
import { h, type Child } from "./dom.ts";
import { consequencePage, incidentPage, postmortemPage, type Area } from "./incident.ts";
import { briefingPage, resultPage, scenariosPage, summaryPage } from "./pages.ts";
import { nextIncident, playedInShift, practice, shiftPlays, totalOf } from "./state.ts";

export interface App {
  go(path: string): void;
  /** Draws the page again without moving the view. */
  refresh(): void;
  link(path: string, text: string, kind?: string): HTMLAnchorElement;
}
const root = document.getElementById("app")!;

const app: App = {
  go(path) {
    if (path === location.pathname) history.replaceState(null, "", path);
    else history.pushState(null, "", path);
    show();
  },
  refresh: () => draw(),
  link: (path, text, kind) => h("a", { href: path, class: kind }, text),
};

function content(path: string): HTMLElement[] {
  const [, area = "", id = "", part = "", ...more] = path.split("/");
  if (more.length === 0) {
    if (area === "result" && !part) return resultPage(app, id);
    if (path === "/") return briefingPage(app);
    if (path === "/summary") return summaryPage(app);
    if (path === "/scenarios") return scenariosPage(app);
    const s = scenarioOf(id);
    if ((area === "incident" || area === "practice") && s && (part === "" || part === "postmortem")) return played(area, s.id, part === "postmortem");
  }
  return [h("h1", { tabindex: "-1" }, "There is no page here"), h("div", { class: "row" }, app.link("/", "Go to the briefing", "button main"))];
}
function played(area: Area, id: string, postmortem: boolean): HTMLElement[] {
  const s = scenarioOf(id)!, play = area === "practice" ? practice.get(id) : playedInShift(id), next = nextIncident();
  if (play) return postmortem ? postmortemPage(app, s, play, area) : consequencePage(app, s, play, area);
  if (area === "incident" && next && next.id !== id) {
    return [h("h1", { tabindex: "-1" }, `${s.title} hasn't come in yet`), h("p", {}, "Incidents arrive in order during a shift."), h("div", { class: "row" }, app.link(`/incident/${next.id}`, `Go to ${next.title}`, "button main"), app.link(`/practice/${id}`, `Practise ${s.title} instead`, "button"))];
  }
  if (postmortem) return [h("h1", { tabindex: "-1" }, "Decide first"), h("p", {}, "The postmortem gives away the answer."), h("div", { class: "row" }, app.link(`/${area}/${id}`, `Go to ${s.title}`, "button main"))];
  return incidentPage(app, s, area);
}

function draw(): void {
  const path = location.pathname;
  const main = h("main", { id: "main" }, content(path));
  document.title = `${main.querySelector("h1")!.textContent} | Incident Room`;
  root.replaceChildren(h("div", { class: "shell" }, h("header", {}, h("p", { class: "banner" }, "A simulation. The company, the people, the amounts and the incidents are invented."), side(path)), main));
}
function show(): void {
  draw();
  root.querySelector<HTMLElement>("h1")!.focus({ preventScroll: true });
  scrollTo(0, 0);
}

function side(path: string): HTMLElement {
  const nav = (to: string, ...text: Child[]): HTMLElement => h("a", { href: to, "aria-current": path === to ? "page" : null }, text);
  const next = nextIncident(), plays = shiftPlays();
  return h("div", { class: "side" },
    h("p", { class: "brand" }, "Incident Room", h("small", {}, "Northwind Freight, agent operations")),
    h("nav", { "aria-label": "Main" }, h("ul", {}, h("li", {}, nav("/", "Briefing")), h("li", {}, nav("/scenarios", "All scenarios")), h("li", {}, nav("/summary", "Shift summary")))),
    h("nav", { "aria-label": "Incidents of this shift" }, h("p", { class: "nav-title" }, "This shift"), h("ol", {}, SCENARIOS.map((s) => {
      const play = playedInShift(s.id);
      return h("li", {}, play ? nav(`/incident/${s.id}`, h("span", {}, s.title), h("span", { class: "num" }, totalOf([play]))) : s === next ? nav(`/incident/${s.id}`, h("span", {}, s.title), h("span", {}, "open")) : h("span", { class: "later" }, s.title));
    }))),
    h("p", { class: "quiet num so-far" }, `${plays.length} of ${SCENARIOS.length} done, ${totalOf(plays)} points`));
}

document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest("a");
  if (!link || link.origin !== location.origin || link.hash || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  app.go(link.pathname);
});
addEventListener("popstate", show);
draw();
