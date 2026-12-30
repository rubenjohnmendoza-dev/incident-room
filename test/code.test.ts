import { describe, expect, it } from "vitest";
import { decode, encode, parseProgress, serializeProgress } from "../src/engine/code.ts";
import { recommended, scoreOf, subsets } from "../src/engine/play.ts";
import { SCENARIOS } from "../src/engine/scenarios/index.ts";

const best = SCENARIOS.map(recommended);

describe("a result code", () => {
  it("AT-16 gives back every play", () => {
    for (const [i, s] of SCENARIOS.entries()) for (const checks of subsets(s.checks.map((c) => c.id))) for (const cause of s.causes) for (const choice of s.choices) {
      const plays = best.with(i, { scenario: s.id, checks, cause: cause.id, choice: choice.id });
      expect(decode(encode(plays))).toEqual(plays);
    }
  });

  it("AT-16 is short and holds nothing but choices", () => {
    expect(encode(best)).toMatch(/^1-[a-z0-5]{24}$/);
    expect(() => encode(best.slice(1))).toThrow("isn't finished");
  });

  it("AT-16 is refused if it was changed into something impossible", () => {
    const good = encode(best);
    const bad = ["", "1", "1-", good.slice(0, -1), `${good}a`, good.replace("1-", "2-"), `${good}-x`, good.toUpperCase(), `1-${"9".repeat(24)}`, `1-${"5".repeat(24)}`, good.replace(/.$/, "z"), "<img src=x onerror=alert(1)>", `1-${"é".repeat(24)}`, `1-q${good.slice(3)}`];
    for (const code of bad) expect([code, decode(code)]).toEqual([code, null]);
  });

  it("AT-16 can't carry a score: another code means other choices", () => {
    const total = (code: string) => decode(code)!.reduce((sum, p) => sum + scoreOf(SCENARIOS.find((s) => s.id === p.scenario)!, p).total, 0);
    expect(total(encode(best))).toBe(800);
    expect(total(encode(best.with(0, { ...best[0]!, choice: "wait" })))).toBeLessThan(800);
  });
});

describe("saved progress", () => {
  it("AT-17 holds the choices only", () => {
    const text = serializeProgress([{ ...best[0]!, total: 100 } as never]);
    expect(text).not.toContain("total");
    expect(parseProgress(text)).toEqual([best[0]]);
  });

  it("AT-17 drops what isn't a possible play", () => {
    const wrap = (...plays: unknown[]) => JSON.stringify({ plays });
    const damaged = [null, "", "{", "[]", "null", '{"plays":5}', wrap({ ...best[0], total: 100 }), wrap({ ...best[0], choice: "win" }), wrap({ ...best[0], cause: "none" }), wrap({ ...best[0], checks: ["lookup", "lookup"] }), wrap({ ...best[0], checks: "lookup" }), wrap({ ...best[0], scenario: "extra" }), wrap(null, 5)];
    for (const text of damaged) expect([text, parseProgress(text)]).toEqual([text, []]);
    expect(parseProgress(wrap(best[1], { bad: 1 }, best[0], { ...best[0], choice: "wait" }))).toEqual([best[0], best[1]]);
  });
});
