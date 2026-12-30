import { SCENARIOS } from "./scenarios/index.ts";
import { RULES_VERSION, type Play } from "./types.ts";

/**
 * A finished shift as a short code. It holds the choices and nothing else, so whoever opens the
 * link computes the score again. For each incident: checks (one letter), cause, choice.
 */
const ALPHABET = "abcdefghijklmnopqrstuvwxyz012345";

export function encode(plays: readonly Play[]): string {
  return `${RULES_VERSION}-${SCENARIOS.map((s) => {
    const play = plays.find((p) => p.scenario === s.id);
    if (!play) throw new Error("The shift isn't finished");
    const checks = s.checks.reduce((bits, c, i) => bits + (play.checks.includes(c.id) ? 2 ** i : 0), 0);
    return [checks, s.causes.findIndex((c) => c.id === play.cause), s.choices.findIndex((c) => c.id === play.choice)].map((n) => ALPHABET[n]).join("");
  }).join("")}`;
}

/** Null for everything that encode() can't have made. */
export function decode(code: string): Play[] | null {
  const [version, body, ...rest] = code.split("-");
  if (version !== String(RULES_VERSION) || rest.length || body?.length !== SCENARIOS.length * 3) return null;
  const plays: Play[] = [];
  for (const [i, s] of SCENARIOS.entries()) {
    const [checks, cause, choice] = [...body.slice(i * 3, i * 3 + 3)].map((c) => ALPHABET.indexOf(c)) as [number, number, number];
    if (checks < 0 || checks >= 2 ** s.checks.length || !s.causes[cause] || !s.choices[choice]) return null;
    plays.push({ scenario: s.id, checks: s.checks.filter((_, bit) => checks & (2 ** bit)).map((c) => c.id), cause: s.causes[cause]!.id, choice: s.choices[choice]!.id });
  }
  return plays;
}

/** Accepts only plays that are possible, each incident once. Used for saved progress. */
export function isPlay(value: unknown): value is Play {
  if (typeof value !== "object" || value === null) return false;
  const { scenario, checks, cause, choice, ...rest } = value as Record<string, unknown>;
  const s = SCENARIOS.find((x) => x.id === scenario);
  return s !== undefined && Object.keys(rest).length === 0 && Array.isArray(checks) && new Set(checks).size === checks.length
    && checks.every((c) => s.checks.some((x) => x.id === c)) && s.causes.some((c) => c.id === cause) && s.choices.some((c) => c.id === choice);
}
export function parseProgress(text: string | null): Play[] {
  try {
    const { plays } = JSON.parse(text ?? "") as { plays: unknown };
    if (!Array.isArray(plays)) return [];
    return SCENARIOS.flatMap((s) => plays.filter(isPlay).find((p) => p.scenario === s.id) ?? []);
  } catch {
    return [];
  }
}
export const serializeProgress = (plays: readonly Play[]): string => JSON.stringify({ plays: plays.map(({ scenario, checks, cause, choice }) => ({ scenario, checks, cause, choice })) });
