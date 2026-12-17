import { expect, type Page } from "@playwright/test";
import { sql } from "./local-supabase";

/** Accept every confirm() (edit, delete, "Limpiar"). */
export function acceptDialogs(page: Page) {
  page.on("dialog", (dialog) => void dialog.accept());
}

/** Checkboxes the signed-in user can change (verification). */
export const enabledCheckboxes = (scope: { locator: Page["locator"] }) =>
  scope.locator("input[type=checkbox]:not([disabled])");

/** The list row of a sheet, found by text unique to it. */
export function sheetRow(page: Page, text: string) {
  return page.getByRole("row").filter({ hasText: text });
}

/**
 * Fills the header, walks the wizard to the end and saves. Leaves the page on
 * /hojas-origen.
 */
export async function saveThroughWizard(
  page: Page,
  header: { descripcion: string; claveExterna: string },
) {
  await page.locator("#descripcion").fill(header.descripcion);
  await page.locator("#claveExterna").fill(header.claveExterna);
  await walkToEndAndSave(page);
}

export async function walkToEndAndSave(page: Page) {
  const finalizar = page.getByRole("button", { name: "Finalizar" });
  for (let i = 0; i < 12 && !(await finalizar.isVisible()); i++) {
    await page.getByRole("button", { name: "Siguiente" }).click();
  }
  await finalizar.click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.waitForURL("**/hojas-origen");
}

/** Escapes a value for a single-quoted SQL literal. */
export const q = (value: string) => `'${value.replace(/'/g, "''")}'`;

/** Inserts a design file row (as postgres; local database only). */
export function insertFile(id: string, ownerId: string, filename: string) {
  const pathname = `diseno/${ownerId}/${filename}`;
  sql(`INSERT INTO public.diseno_files (id, user_id, blob_url, blob_pathname, filename, file_size, content_type, file_type)
       VALUES (${q(id)}, ${q(ownerId)}, ${q(`https://example.test/${pathname}`)}, ${q(pathname)}, ${q(filename)}, 100, 'image/png', 'image')`);
}

/** Inserts a sheet owned by `ownerId` that links `fileIds`. */
export function insertSheet(opts: {
  id: string;
  ownerId: string;
  ownerEmail: string;
  rhinoCode: string;
  fileIds?: string[];
}) {
  const data = {
    metadata: {
      creadoPor: opts.ownerEmail,
      fechaGuardado: "2026-12-01T12:00:00.000Z",
      fechaFormateada: "01/12/2026, 06:00:00",
      verificadoPor: null,
    },
    Preparacion: { espesores: [], espesorCustom: null, tolerancia: null, origen: null, origenCustom: null },
    Diseno: {
      archivos: (opts.fileIds ?? []).map((id) => ({
        id,
        nombre: `${id}.png`,
        tipo: "image",
        tamaño: 100,
        url: `https://example.test/diseno/${opts.ownerId}/${id}.png`,
      })),
    },
    Corte: { ejeX: null, ejeY: null, area: null },
    Barrenos: { aplica: false, cantidad: 0, barrenos: [] },
    Templado: { tipoMolde: null, tipoProceso: null, radioCilindro: null },
    Pulido: { metrosLineales: null, tipoPulido: null },
    Serigrafia: { aplica: false, color: null, defroster: { aplica: false, area: null } },
    Marca: { marca: null, colorMarca: null, numeroMain: null, coordenadasMain: null },
    Observaciones: { notas: null },
  };
  sql(`INSERT INTO public.origin_sheets (id, user_id, rhino_code, descripcion, clave_externa, data)
       VALUES (${q(opts.id)}, ${q(opts.ownerId)}, ${q(opts.rhinoCode)}, ${q(`Hoja ${opts.rhinoCode}`)}, NULL, ${q(JSON.stringify(data))}::jsonb)`);
}

export const count = (query: string) => Number(sql(query));

/** Waits for the app's DELETE /api/upload/<id> and returns its JSON body. */
export async function fileDeleteResponse(page: Page, fileId: string) {
  const response = await page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().endsWith(`/api/upload/${fileId}`),
  );
  expect(response.status()).toBe(200);
  return (await response.json()) as { success: boolean; kept?: boolean };
}
