import { test as setup, expect } from "@playwright/test";
import { USERS, PASSWORD, SWEEP_AT_KEY, authFile, type Role } from "./users";

// Signs in once per role and saves the session; the specs start signed in
// through `test.use({ storageState: authFile(role) })`.
for (const role of Object.keys(USERS) as Role[]) {
  setup(`sign in as ${role}`, async ({ page, context }) => {
    await page.goto("/login");
    await page.locator("#login-email").fill(USERS[role].email);
    await page.locator("#login-password").fill(PASSWORD);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL((url) => url.pathname === "/");

    // The session cookie is named after the Supabase host: a local stack
    // gives sb-127-auth-token. Anything else means the app talks to a real
    // project, and the suite stops before writing to it.
    const cookies = await context.cookies();
    const session = cookies.find((c) => /^sb-.*-auth-token/.test(c.name));
    expect(session?.name, "app must use the local Supabase").toMatch(/^sb-(127|localhost)-/);

    // The daily abandoned-upload sweep (UploadSweep) stays off in the specs,
    // so it never removes another test's files mid-test; cleanup.spec.ts
    // turns it back on where it tests it.
    await page.evaluate((key) => localStorage.setItem(key, String(Date.now() + 10 * 365 * 86_400_000)), SWEEP_AT_KEY);

    await context.storageState({ path: authFile(role) });
  });
}
