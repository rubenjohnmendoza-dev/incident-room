import { parseProgress, serializeProgress } from "../engine/code.ts";
import { scoreOf } from "../engine/play.ts";
import { SCENARIOS, scenarioOf } from "../engine/scenarios/index.ts";
import type { Play, Scenario } from "../engine/types.ts";

const KEY = "incident-room.v1";

/** Storage can be switched off in the browser. Then the shift lasts until the page is closed. */
function read(): Play[] {
  try { return parseProgress(localStorage.getItem(KEY)); } catch { return []; }
}
let plays = read();
export const practice = new Map<string, Play>();
/** What is picked in an incident that isn't decided yet. */
export interface Draft { checks: string[]; cause: string | null; choice: string | null }
const drafts = new Map<string, Draft>();

export function draftOf(key: string): Draft {
  const draft = drafts.get(key) ?? { checks: [], cause: null, choice: null };
  drafts.set(key, draft);
  return draft;
}
export const shiftPlays = (): readonly Play[] => plays;
export const playedInShift = (id: string): Play | undefined => plays.find((p) => p.scenario === id);
export const nextIncident = (): Scenario | undefined => SCENARIOS.find((s) => !playedInShift(s.id));

export function save(play: Play, inPractice: boolean): void {
  drafts.delete(`${inPractice ? "practice" : "incident"}/${play.scenario}`);
  if (inPractice) return void practice.set(play.scenario, play);
  plays = [...plays.filter((p) => p.scenario !== play.scenario), play];
  try { localStorage.setItem(KEY, serializeProgress(plays)); } catch { /* It stays in memory. */ }
}
export function forget(): void {
  plays = [];
  drafts.clear();
  practice.clear();
  try { localStorage.removeItem(KEY); } catch { /* Nothing was stored. */ }
}
export const totalOf = (list: readonly Play[]): number => list.reduce((sum, p) => sum + scoreOf(scenarioOf(p.scenario)!, p).total, 0);
