import { defineConfig, devices } from "@playwright/test";
import { localSupabaseEnv } from "./e2e/local-supabase";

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
    env: localSupabaseEnv(),
  },
});
