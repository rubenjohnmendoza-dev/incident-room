import { defineConfig } from "@playwright/test";

const url = "http://localhost:8793";

export default defineConfig({
  testDir: "e2e",
  // Half of the cores, so that the computer stays usable.
  workers: "50%",
  fullyParallel: true,
  timeout: 45_000,
  reporter: "list",
  use: { baseURL: url, ...(process.env["CI"] ? {} : { channel: "chrome" }) },
  webServer: { command: "npm run build && npx wrangler dev --port 8793 --persist-to .wrangler/e2e", url, reuseExistingServer: false, timeout: 90_000, env: { WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" } },
});
