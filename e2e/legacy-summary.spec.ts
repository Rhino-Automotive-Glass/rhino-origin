import { test, expect } from "@playwright/test";
import { acceptDialogs, q, sheetRow } from "./helpers";
import { sql } from "./local-supabase";
import { authFile, USERS } from "./users";

test.use({ storageState: authFile("editor") });

function insertLegacySheet(id: string, data: unknown) {
  sql(`INSERT INTO public.origin_sheets (id, user_id, descripcion, data)
       VALUES (${q(id)}, ${q(USERS.editor.id)}, ${q(id)}, ${q(JSON.stringify(data))}::jsonb)`);
}

test("summary opens without preparation or other steps and leaves stored JSON intact", async ({ page }) => {
  const id = `Legacy-${Date.now()}`;
  const data = { metadata: { creadoPor: USERS.editor.email }, Observaciones: { notas: "Nota original" } };
  insertLegacySheet(id, data);
  try {
    await page.goto("/hojas-origen");
    await sheetRow(page, id).getByTitle("Ver resumen").click();
    await expect(page.getByText("Espesores: —")).toBeVisible();
    await expect(page.getByText("Nota original")).toBeVisible();
    await expect(page.getByText("No aplica", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    await expect(sheetRow(page, id)).toBeVisible();
    expect(JSON.parse(sql(`SELECT data FROM public.origin_sheets WHERE id = ${q(id)}`))).toEqual(data);
  } finally {
    sql(`DELETE FROM public.origin_sheets WHERE id = ${q(id)}`);
  }
});

test("missing metadata and partial nested fields allow viewing and editing", async ({ page }) => {
  acceptDialogs(page);
  const id = `Partial-${Date.now()}`;
  insertLegacySheet(id, {
    Preparacion: { espesores: [null, "5", {}], origen: {} },
    Diseno: { archivos: [null, { id: crypto.randomUUID(), nombre: "Plano.dxf" }] },
    Corte: { ejeX: 0 },
    Barrenos: { aplica: true, cantidad: 2, barrenos: "invalid" },
    Serigrafia: { aplica: true, color: "negro" },
    Marca: null,
  });
  try {
    await page.goto("/hojas-origen");
    const row = sheetRow(page, id);
    await row.getByTitle("Ver resumen").click();
    for (const line of ["Creado Por: —", "Espesores: 5 mm", "Plano.dxf", "Eje X: 0", "Cantidad: 2", "Defroster: Sin datos"]) {
      await expect(page.getByText(line, { exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();
    await row.getByTitle("Editar").click();
    await expect(page.locator("#descripcion")).toHaveValue(id);
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.getByRole("button", { name: "Ver archivos (1)" })).toBeVisible();
  } finally {
    sql(`DELETE FROM public.origin_sheets WHERE id = ${q(id)}`);
  }
});
