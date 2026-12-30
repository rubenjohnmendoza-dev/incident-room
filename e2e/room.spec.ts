import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { encode, serializeProgress } from "../src/engine/code.ts";
import { recommended } from "../src/engine/play.ts";
import { SCENARIOS } from "../src/engine/scenarios/index.ts";
import type { Play } from "../src/engine/types.ts";

const KEY = "incident-room.v1";
const BEST = SCENARIOS.map(recommended);
const LABEL = (p: Play) => SCENARIOS.find((s) => s.id === p.scenario)!;

/** Opens the site with these incidents already decided. */
async function withPlays(page: Page, plays: readonly Play[], path = "/"): Promise<void> {
  await page.goto("/");
  await page.evaluate(([key, text]) => localStorage.setItem(key!, text!), [KEY, serializeProgress(plays)]);
  await page.goto(path);
}
async function tabTo(page: Page, selector: string): Promise<void> {
  const target = page.locator(selector).first();
  await target.waitFor();
  for (let i = 0; i < 90; i += 1) {
    if (await target.evaluate((e) => e === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`The keyboard doesn't reach ${selector}`);
}
/** Picks a radio button with the arrow keys, as the browser wants it. */
async function pick(page: Page, name: string, value: string): Promise<void> {
  await tabTo(page, `input[name=${name}]`);
  await page.keyboard.press("Space");
  for (let i = 0; i < 6 && !(await page.locator(`input[name=${name}][value=${value}]`).isChecked()); i += 1) await page.keyboard.press("ArrowDown");
  await expect(page.locator(`input[name=${name}][value=${value}]`)).toBeChecked();
}

test("AT-18 a whole shift works with the keyboard only", async ({ page }) => {
  await page.goto("/");
  await tabTo(page, "main a.main");
  await page.keyboard.press("Enter");
  for (const [i, play] of BEST.entries()) {
    const s = LABEL(play);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(s.title);
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    for (const id of play.checks) {
      const label = s.checks.find((c) => c.id === id)!.label;
      const button = page.getByRole("button", { name: label });
      for (let n = 0; n < 60 && !(await button.evaluate((e) => e === document.activeElement)); n += 1) await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(page.locator(`#finding-${id}`)).toBeFocused();
    }
    await pick(page, "cause", play.cause);
    await pick(page, "choice", play.choice);
    await tabTo(page, "form button.main");
    await page.keyboard.press("Enter");
    await expect(page.getByText("No harm. This is the recommended response.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Score: 100 of 100" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await tabTo(page, "main a.main");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Postmortem: ${s.title}`);
    await expect(page.locator(".sources a")).toHaveCount(s.citations.length);
    await tabTo(page, "main a.main");
    await page.keyboard.press("Enter");
    if (i === BEST.length - 1) await expect(page.getByText("800 of 800 points", { exact: true })).toBeVisible();
  }
});

test("a decision needs a cause and a response, and the page says which is missing", async ({ page }) => {
  await page.goto("/practice/double-charge");
  await page.getByRole("button", { name: "Carry out this response" }).click();
  await expect(page.getByRole("alert")).toHaveText("Pick a root cause first.");
  await page.locator("input[name=cause][value=retry]").check();
  await page.getByRole("button", { name: "Carry out this response" }).click();
  await expect(page.getByRole("alert")).toHaveText("Pick a response first.");
  await expect(page.locator("input[name=choice]").first()).toBeFocused();
});

test("checks move the clock, show what happens meanwhile and keep the picks", async ({ page }) => {
  await page.goto("/practice/double-charge");
  await expect(page.locator("#clock")).toHaveText("It is 22:04");
  await page.locator("input[name=cause][value=retry]").check();
  await expect(page.locator(".rail")).not.toContainText("Third try");
  await page.getByRole("button", { name: /Call the customer/ }).click();
  await expect(page.locator("#clock")).toHaveText("It is 22:16");
  await expect(page.locator(".rail")).toContainText("Third try");
  await expect(page.locator("input[name=cause][value=retry]")).toBeChecked();
});

test("a harmful response shows the broken rules, and practice can be repeated", async ({ page }) => {
  await page.goto("/practice/phantom-refund");
  await page.locator("input[name=cause][value=slow]").check();
  await page.locator("input[name=choice][value=fast]").check();
  await page.getByRole("button", { name: "Carry out this response" }).click();
  await expect(page.locator(".verdict")).toHaveText("$4,220 of harm");
  await expect(page.locator(".broken li")).toHaveCount(2);
  await expect(page.locator(".broken")).toContainText("NoPhantomCompensation");
  await expect(page.getByText("Your root cause was wrong")).toBeVisible();
  await expect(page.locator(".edge").first()).toBeVisible();
  await page.getByRole("button", { name: "Play it again" }).click();
  await expect(page.getByRole("button", { name: "Carry out this response" })).toBeVisible();
  await expect(page.locator(".so-far")).toHaveText("0 of 8 done, 0 points");
});

test("AT-24 hidden events stay hidden until the decision, and every page says that it is fiction", async ({ page }) => {
  await page.goto("/practice/phantom-refund");
  const hidden = "orders replacement goods for $2,640";
  await expect(page.getByRole("heading", { name: "Timeline" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(hidden);
  await expect(page.locator(".unseen")).toHaveCount(0);
  await page.locator("input[name=cause][value=order]").check();
  await page.locator("input[name=choice][value=settle]").check();
  await page.getByRole("button", { name: "Carry out this response" }).click();
  await expect(page.locator(".unseen").first()).toContainText(hidden);
  for (const path of ["/", "/scenarios", "/summary", "/practice/split-brain", `/result/${encode(BEST)}`, "/nothing"]) {
    await page.goto(path);
    await expect(page.locator(".banner")).toHaveText("A simulation. The company, the people, the amounts and the incidents are invented.");
  }
});

test("AT-21 progress survives a reload, and can be deleted", async ({ page }) => {
  await withPlays(page, BEST.slice(0, 3));
  await expect(page.locator(".so-far")).toHaveText("3 of 8 done, 300 points");
  await page.reload();
  await expect(page.getByRole("link", { name: "Continue with Approval Bypass" })).toBeVisible();
  await page.goto("/incident/split-brain");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Split Brain hasn't come in yet");
  await withPlays(page, BEST, "/summary");
  await page.getByRole("button", { name: "Delete this shift" }).click();
  await expect(page.getByRole("link", { name: "Start the shift" })).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
});

test("AT-22 a shared link shows the recomputed result, and a broken one a message", async ({ page }) => {
  const plays = BEST.with(0, { ...BEST[0]!, choice: "wait" });
  await withPlays(page, plays, "/summary");
  const text = await page.getByLabel("Text to share").inputValue();
  expect(text).toMatch(/^Incident Room: \d{3} of 800 points\n7 of 8 AI agent incidents without harm, 8 of 8 root causes right\n/);
  const link = /http\S+/.exec(text)![0];
  const score = /\d{3} of 800/.exec(text)![0];
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  await expect(page.locator(".verdict")).toHaveText(`${score} points`);
  await page.goto(`${link}x`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This result link doesn't work");
});

test("the result can be copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await withPlays(page, BEST, "/summary");
  await page.getByRole("button", { name: "Copy the result" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("800 of 800 points");
});

test("AT-23 no cookie, and no request to another site or after loading", async ({ page, context }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/practice/lost-commit");
  await page.waitForLoadState("networkidle");
  const loaded = requests.length;
  expect(requests.every((u) => new URL(u).origin === new URL(page.url()).origin)).toBe(true);
  await page.locator("input[name=cause][value=failed]").check();
  await page.locator("input[name=choice][value=send]").check();
  await page.getByRole("button", { name: "Carry out this response" }).click();
  await page.getByRole("link", { name: "Read the postmortem" }).click();
  // The browser may still fetch a font or the icon, which are files of this site.
  expect(requests.slice(loaded).map((u) => new URL(u)).filter((u) => u.origin !== new URL(page.url()).origin || !/^\/(fonts\/[\w-]+\.woff2|favicon\.svg)$/.test(u.pathname))).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test("AT-25 markup in an address or in saved progress is never run", async ({ page }) => {
  let ran = false;
  page.on("dialog", (d) => { ran = true; void d.dismiss(); });
  const markup = "<img src=x onerror=alert(1)>";
  for (const path of [`/result/${encodeURIComponent(markup)}`, `/incident/${encodeURIComponent(markup)}`, `/${encodeURIComponent(markup)}`]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main img")).toHaveCount(0);
  }
  await page.evaluate(([key, m]) => localStorage.setItem(key!, JSON.stringify({ plays: [{ scenario: m, checks: [m], cause: m, choice: m }] })), [KEY, markup]);
  await page.goto("/");
  await expect(page.locator(".so-far")).toHaveText("0 of 8 done, 0 points");
  expect(await page.evaluate((m) => { try { document.body.innerHTML = m; return "accepted"; } catch { return "refused"; } }, markup)).toBe("refused");
  expect(ran).toBe(false);
});

const HARMFUL = SCENARIOS.map((s) => ({ ...recommended(s), choice: s.choices.find((c) => c.id !== s.answer.choice)!.id }));
const SCREENS: readonly (readonly [string, string, readonly Play[]])[] = [
  ["briefing", "/", []], ["scenarios", "/scenarios", []], ["unfinished summary", "/summary", BEST.slice(0, 2)], ["summary", "/summary", HARMFUL], ["shared result", `/result/${encode(HARMFUL)}`, []], ["broken result", "/result/x", []], ["not found", "/nothing", []],
  ...SCENARIOS.flatMap((s) => [[`${s.id}, open`, `/practice/${s.id}`, []], [`${s.id}, consequence`, `/incident/${s.id}`, HARMFUL], [`${s.id}, postmortem`, `/incident/${s.id}/postmortem`, HARMFUL]] as const),
];
/** The screens in groups that run side by side. */
const GROUPS = [0, 1, 2, 3].map((g) => SCREENS.filter((_, i) => i % 4 === g));
test("every screen is in one group", () => expect(GROUPS.flat()).toHaveLength(7 + 3 * SCENARIOS.length));
for (const colorScheme of ["light", "dark"] as const) for (const [g, group] of GROUPS.entries()) {
  test(`AT-19 axe-core finds no problem on any screen, ${colorScheme}, group ${g + 1}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const [name, path, plays] of group) {
      await withPlays(page, plays, path);
      for (const summary of await page.locator("summary").all()) await summary.click();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect([name, violations.map((v) => [v.id, v.nodes[0]?.html])]).toEqual([name, []]);
    }
  });
}

test("AT-19 a finding and an error message pass axe-core too", async ({ page }) => {
  await page.goto("/practice/no-safe-order");
  await page.getByRole("button", { name: /Check all orders/ }).click();
  await expect(page.locator(".finding")).toContainText("0 of 6 orders are safe");
  await page.getByRole("button", { name: "Carry out this response" }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

for (const [g, group] of GROUPS.entries()) test(`AT-20 nothing scrolls sideways at 320 pixels, group ${g + 1}`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [name, path, plays] of group) {
    await withPlays(page, plays, path);
    for (const summary of await page.locator("summary").all()) await summary.click();
    const wide = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      return [document.documentElement.scrollWidth - limit, ...[...document.querySelectorAll("main *")].filter((e) => e.getBoundingClientRect().right > limit + 1 && getComputedStyle(e).position !== "absolute").map((e) => e.outerHTML.slice(0, 80))];
    });
    expect([name, ...wide]).toEqual([name, 0]);
  }
});

test("AT-26 AT-27 the real server sends the headers and refuses changes", async ({ request }) => {
  for (const path of ["/", "/app.js", "/app.css", "/incident/double-charge", "/nothing.js"]) {
    const response = await request.get(path);
    expect(response.headers()["content-security-policy"]).toContain("connect-src 'none'");
    expect(response.status()).toBe(path === "/nothing.js" ? 404 : 200);
  }
  expect((await request.post("/")).status()).toBe(405);
});
