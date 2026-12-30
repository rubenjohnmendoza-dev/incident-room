import type { TraceLine } from "../engine/kernel.ts";
import { linkTo, PROJECTS, SOURCES } from "../engine/sources.ts";
import type { Citation, Scenario } from "../engine/types.ts";
import { h, type Child } from "./dom.ts";
import { ROLE_TEXT } from "./words.ts";

export const clock = (s: Scenario, minute: number): string => {
  const m = (((s.startsAt + minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
export const minutes = (n: number): string => `${n} ${n === 1 ? "minute" : "minutes"}`;
export const severity = (s: Scenario): HTMLElement => h("span", { class: `sev sev${s.severity}` }, `Severity ${s.severity}`);

function entry(s: Scenario, line: TraceLine, lanes: boolean): HTMLElement {
  const unseen = lanes && !line.seen;
  const text = h("div", { class: "what" }, unseen && h("span", { class: "lane-note" }, "Not visible at the time. "), h("strong", {}, `${line.who}: `), line.text);
  return h("li", { class: `line ${line.kind}${unseen ? " unseen" : ""}` }, h("span", { class: "when num" }, clock(s, line.at)), text,
    lanes && line.kind === "outside" && h("div", { class: "edge" }, h("span", {}, "From here on, an undo doesn't help")));
}

/** What was visible up to now. Hidden events are left out, not marked, so nothing gives them away. */
export const visibleTimeline = (s: Scenario, trace: readonly TraceLine[]): HTMLElement => h("ol", { class: "rail" }, trace.filter((t) => t.seen).map((t) => entry(s, t, false)));

/** The same night in two lanes: what people could see, and what really happened. */
export function fullTimeline(s: Scenario, trace: readonly TraceLine[], resolvedAt: number): HTMLElement {
  const mark = (text: string): HTMLElement => h("li", { class: "mark" }, text);
  const part = (from: number, to: number): HTMLElement[] => trace.filter((t) => t.at > from && t.at <= to).map((t) => entry(s, t, true));
  const rest = part(resolvedAt, Infinity);
  return h("div", {},
    h("div", { class: "lanes", "aria-hidden": "true" }, h("span", {}, "What people could see"), h("span", {}, "What nobody could see")),
    h("ol", { class: "rail two-lanes" }, part(-Infinity, 0), mark(`${clock(s, 0)}, the page reaches you`), part(0, resolvedAt), mark(`${clock(s, resolvedAt)}, you are done`), rest.length ? rest : h("li", { class: "line info" }, h("span", { class: "when" }), h("div", { class: "what" }, "Nothing else happens."))));
}

export function citations(list: readonly Citation[]): HTMLElement {
  return h("ul", { class: "sources" }, list.map((c) => {
    const source = SOURCES[c.source]!;
    return h("li", {}, h("strong", {}, ROLE_TEXT[c.role]), h("p", {}, c.says), h("a", { href: linkTo(c.source) }, `${source.title}, ${PROJECTS[source.project]!.name}`), h("small", { class: "quiet" }, `${source.path}, line ${source.line}`));
  }));
}

export function table(caption: string, head: readonly string[], rows: readonly (readonly Child[])[], numeric: readonly number[] = []): HTMLElement {
  const cls = (i: number): string | null => (numeric.includes(i) ? "num" : null);
  return h("table", { class: "stack" }, h("caption", { class: "hidden" }, caption),
    h("thead", {}, h("tr", {}, head.map((t, i) => h("th", { scope: "col", class: cls(i) }, t)))),
    h("tbody", {}, rows.map((row) => h("tr", {}, row.map((cell, i) => i === 0 ? h("th", { scope: "row" }, cell) : h("td", { class: cls(i) }, h("span", { class: "cell-label" }, `${head[i]}: `), cell))))));
}
