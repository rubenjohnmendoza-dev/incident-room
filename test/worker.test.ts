import { describe, expect, it } from "vitest";
import worker, { HEADERS } from "../src/worker/index.ts";

/** Stands in for Cloudflare's static files: a file, or the app for every other address. */
const env = { ASSETS: { fetch: async (r: Request) => new URL(r.url).pathname === "/app.js" ? new Response("code", { headers: { "Content-Type": "text/javascript" } }) : new Response("<!doctype html>", { headers: { "Content-Type": "text/html; charset=utf-8" } }) } };
const ask = (path: string, method = "GET"): Promise<Response> => (worker.fetch as unknown as (r: Request, e: typeof env) => Promise<Response>)(new Request(`https://room.example${path}`, { method }), env);

describe("the Worker", () => {
  it("AT-26 puts the security headers on every answer", async () => {
    for (const response of [await ask("/"), await ask("/app.js"), await ask("/gone.js"), await ask("/", "POST")]) {
      for (const [name, value] of Object.entries(HEADERS)) expect(response.headers.get(name)).toBe(value);
    }
    const policy = HEADERS["Content-Security-Policy"]!.split("; ");
    for (const part of ["default-src 'none'", "script-src 'self'", "connect-src 'none'", "frame-ancestors 'none'", "require-trusted-types-for 'script'", "trusted-types 'none'"]) expect(policy).toContain(part);
    expect(policy.join()).not.toMatch(/unsafe|\*|https?:/);
    expect(HEADERS).toMatchObject({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" });
  });

  it("AT-26 sends plain HTTP to HTTPS, except on this computer", async () => {
    const plain = (address: string): Promise<Response> => (worker.fetch as unknown as (r: Request, e: typeof env) => Promise<Response>)(new Request(address), env);
    const response = await plain("http://room.example/result/x");
    expect([response.status, response.headers.get("Location")]).toEqual([308, "https://room.example/result/x"]);
    expect((await plain("http://localhost:8792/")).status).toBe(200);
  });

  it("AT-27 only reads, and says when a file is missing", async () => {
    expect((await ask("/")).status).toBe(200);
    expect((await ask("/", "HEAD")).status).toBe(200);
    expect(await (await ask("/app.js")).text()).toBe("code");
    expect((await ask("/incident/double-charge")).status).toBe(200);
    for (const path of ["/gone.js", "/fonts/none.woff2", "/.env.txt"]) expect((await ask(path)).status).toBe(404);
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) expect((await ask("/", method)).status).toBe(405);
  });
});
