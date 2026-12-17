import { test, expect } from "@playwright/test";
import { sql } from "./local-supabase";
import { authFile, SEEDED_SHEET, USERS } from "./users";
import {
  acceptDialogs, count, enabledCheckboxes, fileDeleteResponse, insertFile, insertSheet, q,
  saveThroughWizard, sheetRow, walkToEndAndSave,
} from "./helpers";

test.use({ storageState: authFile("editor") });
test.beforeEach(({ page }) => acceptDialogs(page));

test("creates, edits and deletes an own sheet", async ({ page }) => {
  const stamp = Date.now();
  const descripcion = `E2E creada ${stamp}`;
  const editada = `E2E editada ${stamp}`;

  await page.goto("/");
  await saveThroughWizard(page, { descripcion, claveExterna: `CLAVE-${stamp}` });

  const row = sheetRow(page, descripcion);
  await expect(row).toBeVisible();
  await expect(row).toContainText(USERS.editor.email);
  // The database sets the creator from the session, whatever the browser sends.
  expect(
    sql(`SELECT user_id || '|' || (data->'metadata'->>'creadoPor') FROM public.origin_sheets WHERE descripcion = ${q(descripcion)}`),
  ).toBe(`${USERS.editor.id}|${USERS.editor.email}`);

  // Edit: the form opens with the sheet, and saving updates the same row.
  await row.getByTitle("Editar").click();
  await expect(page.locator("#descripcion")).toHaveValue(descripcion);
  await page.locator("#descripcion").fill(editada);
  await walkToEndAndSave(page);
  await expect(sheetRow(page, editada)).toBeVisible();
  await expect(sheetRow(page, descripcion)).toHaveCount(0);
  expect(count(`SELECT count(*) FROM public.origin_sheets WHERE clave_externa = ${q(`CLAVE-${stamp}`)}`)).toBe(1);

  // Delete.
  await sheetRow(page, editada).getByTitle("Eliminar").click();
  await expect(sheetRow(page, editada)).toHaveCount(0);
  expect(count(`SELECT count(*) FROM public.origin_sheets WHERE clave_externa = ${q(`CLAVE-${stamp}`)}`)).toBe(0);
});

test("cannot edit, delete or verify another editor's sheet", async ({ page }) => {
  await page.goto("/hojas-origen");
  const row = sheetRow(page, SEEDED_SHEET.rhinoCode);
  await expect(row).toBeVisible();
  await expect(row.getByTitle("Ver resumen")).toBeVisible();
  await expect(row.getByTitle("Editar")).toHaveCount(0);
  await expect(row.getByTitle("Eliminar")).toHaveCount(0);
  await expect(enabledCheckboxes(row)).toHaveCount(0);
});

test("a file dropped in an edit is deleted once the edit is saved", async ({ page }) => {
  const stamp = Date.now();
  const sheetId = `HO-E2E-DROP-${stamp}`;
  const fileId = crypto.randomUUID();
  insertFile(fileId, USERS.editor.id, `${fileId}.png`);
  insertSheet({ id: sheetId, ownerId: USERS.editor.id, ownerEmail: USERS.editor.email, rhinoCode: `DROP-${stamp}`, fileIds: [fileId] });

  await page.goto("/hojas-origen");
  await sheetRow(page, `DROP-${stamp}`).getByTitle("Editar").click();
  await page.getByRole("button", { name: "Siguiente" }).click(); // Diseño

  // Removing it from the form keeps it: the saved sheet still links to it.
  await page.getByRole("button", { name: "Ver archivos (1)" }).click();
  // The thumbnail comes through the app: the store is private.
  await expect(page.getByRole("img", { name: `${fileId}.png` })).toHaveAttribute("src", `/api/upload/${fileId}`);
  const removal = fileDeleteResponse(page, fileId);
  await page.getByTitle("Eliminar archivo").click();
  expect(await removal).toMatchObject({ success: true, kept: true });
  expect(count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(fileId)}`)).toBe(1);
  await page.getByRole("button", { name: "Cerrar" }).click();

  // Saving the sheet without it deletes it.
  const discard = fileDeleteResponse(page, fileId);
  await walkToEndAndSave(page);
  expect((await discard).kept).toBeUndefined();
  expect(count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(fileId)}`)).toBe(0);
  expect(sql(`SELECT jsonb_array_length(data->'Diseno'->'archivos') FROM public.origin_sheets WHERE id = ${q(sheetId)}`)).toBe("0");

  sql(`DELETE FROM public.origin_sheets WHERE id = ${q(sheetId)}`);
});
