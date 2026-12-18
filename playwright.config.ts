import { defineConfig, devices } from "@playwright/test";
import { localSupabaseEnv } from "./e2e/local-supabase";
import { e2eBlobToken } from "./e2e/blob-store";

/**
 * End-to-end tests against a LOCAL Supabase loaded by `npm run e2e:db`
 * (production snapshot + test users), never the shared production project:
 * the tests sign in and create, edit, verify and delete sheets.
 *
 * The app runs as a production build (`next build && next start`) because
 * NEXT_PUBLIC_* values are fixed at build time; the build reads the local
 * stack's URL and key from `supabase status`.
 */

/** Not 3000, so a dev server wired to production is never reused. */
const PORT = 3200;

export default defineConfig({
  testDir: "./e2e",
  // The tests share one database: run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: `npx next build && npx next start --port ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 300_000,
    // The app's design-file store is the CI-only rhino-origin-e2e store when
    // E2E_BLOB_READ_WRITE_TOKEN is set, and none otherwise: never a store
    // token that happens to be in the shell.
    env: { ...localSupabaseEnv(), DESIGN_READ_WRITE_TOKEN: e2eBlobToken() ?? "" },
  },
});
