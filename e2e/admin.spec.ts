import { test, expect } from "@playwright/test";
import { authFile, USERS } from "./users";
import { sql } from "./local-supabase";
import { acceptDialogs, count, fileDeleteResponse, insertFile, insertSheet, q, sheetRow } from "./helpers";

test.use({ storageState: authFile("admin") });
test.beforeEach(({ page }) => acceptDialogs(page));

const owner = { ownerId: USERS.editor2.id, ownerEmail: USERS.editor2.email };
const fileExists = (id: string) => count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(id)}`);

test("a completed Plan task protects its sheet and file until unlinked", async ({ page }) => {
  const id = `PLAN-${Date.now()}`;
  const taskId = crypto.randomUUID();
  const fileId = crypto.randomUUID();
  insertFile(fileId, owner.ownerId, `${fileId}.png`);
  insertSheet({ id, rhinoCode: id, fileIds: [fileId], ...owner });
  sql(`INSERT INTO public.tasks (id, title, "column", origin_sheet_id, origin_sheet_code)
       VALUES (${q(taskId)}, 'Plan test', 'done', ${q(id)}, ${q(id)})`);
  try {
    await page.goto("/hojas-origen");
    const row = sheetRow(page, id);
    const remove = row.getByTitle("Eliminar");
    await remove.click();
    const alert = page.getByRole("alert").filter({ hasText: "Rhino Plan" });
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText("No puedes eliminar esta hoja de origen porque se está usando en Rhino Plan.");
    await expect(remove).toBeEnabled();
    expect(sql(`SELECT origin_sheet_id FROM public.tasks WHERE id = ${q(taskId)}`)).toBe(id);
    expect(fileExists(fileId)).toBe(1);

    sql(`UPDATE public.tasks SET origin_sheet_id = NULL WHERE id = ${q(taskId)}`);
    const discard = fileDeleteResponse(page, fileId);
    await remove.click();
    await expect(row).toHaveCount(0);
    expect(await discard).toMatchObject({ success: true });
    expect(fileExists(fileId)).toBe(0);
  } finally {
    sql(`DELETE FROM public.tasks WHERE id = ${q(taskId)};
         DELETE FROM public.origin_sheets WHERE id = ${q(id)};
         DELETE FROM public.diseno_files WHERE id = ${q(fileId)}`);
  }
});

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
