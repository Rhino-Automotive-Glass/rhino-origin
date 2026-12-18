import { insertFile, insertSheet, q } from "./helpers";
import { sql } from "./local-supabase";
import { test, expect } from "@playwright/test";
import { authFile, type Role } from "./users";
import { HAS_STORE, PNG, putTestBlob, deleteTestBlobs } from "./blob-store";

// Seeded by supabase/e2e/seed.sql: editor2's file, linked by HO-E2E-OTRO.
const FILE = "/api/upload/0000f11e-0000-4000-8000-000000000001";
const SEEDED_PATHNAME = "diseno/00000000-0000-4000-8000-0000000000e2/plano.png";

// Design files are in a private Blob store and open only through the app.
// RLS on diseno_files decides who may read one: the uploader or an admin.
// With the CI store, a permitted request gets the file. Without a store, it
// stops at the store with 503. A refused one never gets that far.
const PERMITTED = HAS_STORE ? 200 : 503;
const expected: Record<Role, number> = {
  editor2: PERMITTED, // uploader
  admin: PERMITTED,
  editor: 404,
  qa: 404,
  viewer: 404,
};

test.beforeAll(async () => {
  if (HAS_STORE) await putTestBlob(SEEDED_PATHNAME);
});

for (const [role, status] of Object.entries(expected) as [Role, number][]) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    test(`reading another's design file: ${status}`, async ({ request }) => {
      const response = await request.get(FILE);
      expect(response.status()).toBe(status);
      expect(response.headers()["content-security-policy"]).toContain("sandbox");
      if (status === 200) {
        expect(response.headers()["content-type"]).toBe("image/png");
        expect(Buffer.compare(await response.body(), PNG)).toBe(0);
      }
    });
  });
}

test("signed out, files lead to the login", async ({ request }) => {
  const response = await request.get(FILE, { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/login$/);
});

test("an admin can still read a linked design after its uploader account is deleted", async ({ browser }) => {
  const owner = crypto.randomUUID();
  const fileId = crypto.randomUUID();
  const pathname = `diseno/${owner}/retained.png`;
  const admin = await browser.newContext({ storageState: authFile("admin") });
  const editor = await browser.newContext({ storageState: authFile("editor") });
  try {
    sql(`INSERT INTO auth.users (id, email) VALUES (${q(owner)}, ${q(owner + "@example.test")})`);
    insertFile(fileId, owner, "retained.png");
    insertSheet({ id: owner, rhinoCode: owner, ownerId: owner, ownerEmail: owner + "@example.test", fileIds: [fileId] });
    if (HAS_STORE) await putTestBlob(pathname);
    sql(`DELETE FROM auth.users WHERE id = ${q(owner)}`);
    expect(sql(`SELECT storage_owner_id FROM diseno_files WHERE id = ${q(fileId)} AND user_id IS NULL`)).toBe(owner);
    const response = await admin.request.get(`/api/upload/${fileId}`);
    expect(response.status()).toBe(PERMITTED);
    if (HAS_STORE) expect(await response.body()).toEqual(PNG);
    expect((await editor.request.get(`/api/upload/${fileId}`)).status()).toBe(404);
  } finally {
    await admin.close();
    await editor.close();
    sql(`DELETE FROM origin_sheets WHERE id = ${q(owner)};
         DELETE FROM diseno_files WHERE id = ${q(fileId)};
         DELETE FROM auth.users WHERE id = ${q(owner)}`);
    if (HAS_STORE) await deleteTestBlobs([pathname]);
  }
});
