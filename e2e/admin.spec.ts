import { test, expect } from "@playwright/test";
import { authFile, USERS } from "./users";
import { acceptDialogs, count, fileDeleteResponse, insertFile, insertSheet, q, sheetRow } from "./helpers";

test.use({ storageState: authFile("admin") });
test.beforeEach(({ page }) => acceptDialogs(page));

const owner = { ownerId: USERS.editor2.id, ownerEmail: USERS.editor2.email };
const fileExists = (id: string) => count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(id)}`);

test("deleting another user's sheet deletes its file", async ({ page }) => {
  const stamp = Date.now();
  const fileId = crypto.randomUUID();
  insertFile(fileId, USERS.editor2.id, `${fileId}.png`);
  insertSheet({ id: `HO-E2E-ADM-${stamp}`, rhinoCode: `ADM-${stamp}`, fileIds: [fileId], ...owner });

  await page.goto("/hojas-origen");
  const discard = fileDeleteResponse(page, fileId);
  await sheetRow(page, `ADM-${stamp}`).getByTitle("Eliminar").click();
  await expect(sheetRow(page, `ADM-${stamp}`)).toHaveCount(0);

  expect(await discard).toMatchObject({ success: true });
  expect(fileExists(fileId)).toBe(0);
});

test("a file another sheet still links to is kept", async ({ page }) => {
  const stamp = Date.now();
  const fileId = crypto.randomUUID();
  insertFile(fileId, USERS.editor2.id, `${fileId}.png`);
  insertSheet({ id: `HO-E2E-A-${stamp}`, rhinoCode: `SHARED-A-${stamp}`, fileIds: [fileId], ...owner });
  insertSheet({ id: `HO-E2E-B-${stamp}`, rhinoCode: `SHARED-B-${stamp}`, fileIds: [fileId], ...owner });

  await page.goto("/hojas-origen");
  const discard = fileDeleteResponse(page, fileId);
  await sheetRow(page, `SHARED-A-${stamp}`).getByTitle("Eliminar").click();
  await expect(sheetRow(page, `SHARED-A-${stamp}`)).toHaveCount(0);

  expect(await discard).toMatchObject({ success: true, kept: true });
  expect(fileExists(fileId)).toBe(1);

  // Deleting the last sheet that links it deletes it.
  const lastDiscard = fileDeleteResponse(page, fileId);
  await sheetRow(page, `SHARED-B-${stamp}`).getByTitle("Eliminar").click();
  expect((await lastDiscard).kept).toBeUndefined();
  expect(fileExists(fileId)).toBe(0);
});
