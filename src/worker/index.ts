interface Env { readonly ASSETS: Fetcher }

export const HEADERS: Readonly<Record<string, string>> = {
  "Content-Security-Policy": [
    "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "font-src 'self'",
    // The page never talks to a server after it has loaded.
    "connect-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
    // The browser itself refuses to turn a string into HTML or a script.
    "require-trusted-types-for 'script'", "trusted-types 'none'",
  ].join("; "),
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
  "Strict-Transport-Security": "max-age=31536000",
};

function secure(response: Response): Response {
  const secured = new Response(response.body, response);
  for (const [name, value] of Object.entries(HEADERS)) secured.headers.set(name, value);
  return secured;
}

/** Serves the static files. There is no API, no storage and nothing to change. */
export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (url.protocol === "http:" && url.hostname !== "localhost") {
      url.protocol = "https:";
      return secure(new Response(null, { status: 308, headers: { Location: url.href } }));
    }
    if (request.method !== "GET" && request.method !== "HEAD") return secure(new Response("Only reading is possible here.\n", { status: 405, headers: { Allow: "GET, HEAD" } }));
    const response = await env.ASSETS.fetch(request);
    // Unknown addresses get the app, which has its own pages. A missing file is still missing.
    const isFile = /\.[a-z0-9]+$/i.test(url.pathname);
    if (isFile && response.ok && response.headers.get("Content-Type")?.startsWith("text/html")) return secure(new Response("Not found.\n", { status: 404 }));
    return secure(response);
  },
} satisfies ExportedHandler<Env>;
