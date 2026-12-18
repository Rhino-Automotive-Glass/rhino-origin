import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { sql } from "./local-supabase";
import { authFile, SEEDED_SHEET, USERS } from "./users";
import { enabledCheckboxes, q, sheetRow } from "./helpers";

const verifier = () =>
  sql(`SELECT coalesce(data->'metadata'->>'verificadoPor', 'null') FROM public.origin_sheets WHERE id = ${q(SEEDED_SHEET.id)}`);

const resetVerification = () =>
  sql(`UPDATE public.origin_sheets SET data = jsonb_set(data, '{metadata,verificadoPor}', 'null') WHERE id = ${q(SEEDED_SHEET.id)}`);

test.describe("quality assurance", () => {
  test.use({ storageState: authFile("qa") });
  test.afterEach(resetVerification);

  test("verifies and un-verifies a sheet, and cannot change it otherwise", async ({ page }) => {
    await page.goto("/hojas-origen");
    const row = sheetRow(page, SEEDED_SHEET.rhinoCode);
    await expect(row).toBeVisible();
    await expect(page.getByRole("link", { name: "Nueva Hoja de Origen" })).toHaveCount(0);
    await expect(row.getByTitle("Editar")).toHaveCount(0);
    await expect(row.getByTitle("Eliminar")).toHaveCount(0);

    // The box follows the database, so it changes after the save, not on click.
    await enabledCheckboxes(row).click();
    await expect(row).toContainText(USERS.qa.email);
    expect(verifier()).toBe(USERS.qa.email);

    await enabledCheckboxes(row).click();
    await expect(row).toContainText("Pendiente");
    expect(verifier()).toBe("null");
  });
});

test.describe("viewer", () => {
  test.use({ storageState: authFile("viewer") });

  test("downloads a sheet summary as a PDF", async ({ page }) => {
    await page.goto("/hojas-origen");
    const row = sheetRow(page, SEEDED_SHEET.rhinoCode);
    const downloading = page.waitForEvent("download");
    await row.getByRole("button", { name: "Descargar PDF" }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(`hoja-de-origen-${SEEDED_SHEET.rhinoCode}.pdf`);
    const pdf = await readFile(await download.path(), "latin1");
    expect(pdf).toMatch(/^%PDF-/);
    expect(pdf).toContain(SEEDED_SHEET.rhinoCode);
    expect(pdf).toContain("Preparación");
    expect(pdf).toContain("Observaciones");
  });

  test("only reads", async ({ page }) => {
    await page.goto("/hojas-origen");
    const row = sheetRow(page, SEEDED_SHEET.rhinoCode);
    await expect(row).toBeVisible();
    await expect(page.getByRole("link", { name: "Nueva Hoja de Origen" })).toHaveCount(0);
    await expect(row.getByTitle("Editar")).toHaveCount(0);
    await expect(row.getByTitle("Eliminar")).toHaveCount(0);
    await expect(enabledCheckboxes(row)).toHaveCount(0);

    await page.goto("/");
    await expect(page.getByText("Acceso de Solo Lectura")).toBeVisible();
  });
});
