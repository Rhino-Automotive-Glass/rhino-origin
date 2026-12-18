import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config";

/**
 * Screenshots for the docs (docs/images/), taken from the local demo data:
 * `npm run docs:screenshots` loads it (scripts/demo-db.sh), builds the app
 * against the local Supabase and runs e2e/docs/*.shots.ts. Never production.
 */
export default defineConfig({
  ...base,
  testDir: "./e2e/docs",
  testMatch: /\.shots\.ts$/,
  retries: 0,
  reporter: "list",
  projects: [
    {
      name: "docs",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
    },
  ],
});
