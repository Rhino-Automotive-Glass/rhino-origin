import { test, expect } from "@playwright/test";
import { USERS, SWEEP_AT_KEY, authFile, type Role } from "./users";
import { count, insertFile, insertSheet, q } from "./helpers";
import { sql } from "./local-supabase";
import { HAS_STORE, RUN_TAG, blobExists, deleteTestBlobs, putTestBlob } from "./blob-store";

// POST /api/upload/cleanup deletes abandoned uploads: files older than 30
// days that no saved sheet links to and the caller's draft does not use.
// Editors sweep their own files, admins everyone's. With the CI Blob store,
// a swept row's blob goes too; without a store only rows are swept
// (blobsChecked: false).

const SWEEP = "/api/upload/cleanup";
const SHEET = "HO-E2E-SWEEP";

const FILE = {
  oldUnlinked: "0000c1ea-0000-4000-8000-000000000001",
  oldLinked: "0000c1ea-0000-4000-8000-000000000002",
  recent: "0000c1ea-0000-4000-8000-000000000003",
  oldInDraft: "0000c1ea-0000-4000-8000-000000000004",
  othersOld: "0000c1ea-0000-4000-8000-000000000005",
} as const;

// Unique per CI run: runs share the CI store.
const pathnameOf = (id: string, ownerId: string) => `diseno/${ownerId}/${id}-${RUN_TAG}.png`;

function insertAgedFile(id: string, ownerId: string, days: number) {
  insertFile(id, ownerId, `${id}-${RUN_TAG}.png`);
  sql(`UPDATE public.diseno_files SET created_at = now() - interval '${days} days' WHERE id = ${q(id)}`);
}

const exists = (id: string) =>
  count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(id)}`) === 1;

const EDITOR_BLOBS = [FILE.oldUnlinked, FILE.oldLinked].map((id) => pathnameOf(id, USERS.editor.id));

async function removeTestData() {
  sql(`DELETE FROM public.origin_sheets WHERE id = ${q(SHEET)}`);
  sql(`DELETE FROM public.diseno_files WHERE id::text LIKE '0000c1ea-%'`);
  if (HAS_STORE) await deleteTestBlobs(EDITOR_BLOBS);
}

test.beforeEach(async () => {
  await removeTestData();
  if (HAS_STORE) await Promise.all(EDITOR_BLOBS.map(putTestBlob));
  const editor = USERS.editor.id;
  insertAgedFile(FILE.oldUnlinked, editor, 40);
  insertAgedFile(FILE.oldLinked, editor, 40);
  insertAgedFile(FILE.recent, editor, 2);
  insertAgedFile(FILE.oldInDraft, editor, 40);
  insertAgedFile(FILE.othersOld, USERS.editor2.id, 40);
  insertSheet({
    id: SHEET,
    ownerId: editor,
    ownerEmail: USERS.editor.email,
    rhinoCode: "E2E-SWEEP",
    fileIds: [FILE.oldLinked],
  });
});

test.afterEach(removeTestData);

test.describe("editor", () => {
  test.use({ storageState: authFile("editor") });

  test("sweeps only their own old, unlinked files outside the draft", async ({ request }) => {
    const response = await request.post(SWEEP, { data: { keep: [FILE.oldInDraft] } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({ files: 1, blobsChecked: HAS_STORE });

    expect(exists(FILE.oldUnlinked)).toBe(false);
    expect(exists(FILE.oldLinked)).toBe(true); // a saved sheet links it
    expect(exists(FILE.recent)).toBe(true); // under 30 days
    expect(exists(FILE.oldInDraft)).toBe(true); // the caller's draft uses it
    expect(exists(FILE.othersOld)).toBe(true); // editor2's

    if (HAS_STORE) {
      const [unlinkedBlob, linkedBlob] = EDITOR_BLOBS;
      expect(await blobExists(unlinkedBlob)).toBe(false); // went with its row
      expect(await blobExists(linkedBlob)).toBe(true);
    }
  });

  test("the app asks for a sweep once a day", async ({ page }) => {
    await page.addInitScript((key) => {
      if (!sessionStorage.getItem("sweep-reset")) {
        localStorage.removeItem(key);
        sessionStorage.setItem("sweep-reset", "1");
      }
    }, SWEEP_AT_KEY);

    const sweep = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith(SWEEP),
    );
    await page.goto("/");
    expect((await sweep).status()).toBe(200);
    await expect.poll(() => exists(FILE.oldUnlinked)).toBe(false);

    // Within the day, a reload sends no second request.
    let again = false;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith(SWEEP)) again = true;
    });
    await page.reload();
    await expect(page.getByRole("banner")).toBeVisible();
    await page.waitForTimeout(1_000);
    expect(again).toBe(false);
  });
});

test.describe("admin", () => {
  test.use({ storageState: authFile("admin") });

  test("sweeps everyone's old, unlinked files", async ({ request }) => {
    const response = await request.post(SWEEP, { data: { keep: [] } });
    expect(response.status()).toBe(200);
    expect((await response.json()).files).toBeGreaterThanOrEqual(3);

    expect(exists(FILE.oldUnlinked)).toBe(false);
    expect(exists(FILE.oldInDraft)).toBe(false); // not the admin's draft
    expect(exists(FILE.othersOld)).toBe(false);
    expect(exists(FILE.oldLinked)).toBe(true);
    expect(exists(FILE.recent)).toBe(true);
    // The seeded file stays: HO-E2E-OTRO links it.
    expect(exists("0000f11e-0000-4000-8000-000000000001")).toBe(true);
  });
});

for (const role of ["qa", "viewer"] as Role[]) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    test("may not sweep", async ({ request }) => {
      const response = await request.post(SWEEP, { data: { keep: [] } });
      expect(response.status()).toBe(403);
      expect(exists(FILE.oldUnlinked)).toBe(true);
    });
  });
}

test("signed out, the sweep leads to the login", async ({ request }) => {
  const response = await request.post(SWEEP, { maxRedirects: 0, data: { keep: [] } });
  expect(response.status()).toBe(307);
  expect(exists(FILE.oldUnlinked)).toBe(true);
});
