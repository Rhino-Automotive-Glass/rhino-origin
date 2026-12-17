import { test, expect } from "@playwright/test";
import { authFile, type Role } from "./users";

// Seeded by supabase/e2e/seed.sql: editor2's file, linked by HO-E2E-OTRO.
const FILE = "/api/upload/0000f11e-0000-4000-8000-000000000001";

// Design files are in a private Blob store and open only through the app.
// RLS on diseno_files decides who may read one: the uploader or an admin.
// Without the store token (as here), a permitted request stops at the store
// with 503; a refused one never gets that far.
const expected: Record<Role, number> = {
  editor2: 503, // uploader
  admin: 503,
  editor: 404,
  qa: 404,
  viewer: 404,
};

for (const [role, status] of Object.entries(expected) as [Role, number][]) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    test(`reading another's design file: ${status}`, async ({ request }) => {
      const response = await request.get(FILE);
      expect(response.status()).toBe(status);
      expect(response.headers()["content-security-policy"]).toContain("sandbox");
    });
  });
}

test("signed out, files lead to the login", async ({ request }) => {
  const response = await request.get(FILE, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/login$/);
});
