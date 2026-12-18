import { test, expect } from "@playwright/test";
import { authFile, USERS } from "./users";
import { acceptDialogs, count, fileDeleteResponse, q, sheetRow, walkToEndAndSave } from "./helpers";
import { sql } from "./local-supabase";
import { HAS_STORE, PNG, RUN_TAG, blobExists } from "./blob-store";

// A real upload through the wizard, against the CI-only Blob store: the
// browser uploads straight to the private store with a token from
// /api/upload, /api/upload/complete records the row, the thumbnail comes
// through GET /api/upload/[id], and deleting the sheet removes row and blob.

test.skip(!HAS_STORE, "needs the CI Blob store (E2E_BLOB_READ_WRITE_TOKEN)");
test.use({ storageState: authFile("editor") });
test.beforeEach(({ page }) => acceptDialogs(page));

test("uploads a design file, shows it through the app, and deletes it with the sheet", async ({ page }) => {
  const stamp = `${RUN_TAG}-${Date.now()}`;
  const descripcion = `E2E subida ${stamp}`;
  const filename = `plano-${stamp}.png`;

  await page.goto("/");
  await page.locator("#descripcion").fill(descripcion);
  await page.locator("#claveExterna").fill(`SUBIDA-${stamp}`);
  await page.getByRole("button", { name: "Siguiente" }).click(); // Diseño

  const completed = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/api/upload/complete"),
  );
  await page.locator('input[type="file"]').setInputFiles({ name: filename, mimeType: "image/png", buffer: PNG });
  const complete = await completed;
  expect(complete.status()).toBe(200);
  const { id } = (await complete.json()) as { id: string };

  const pathname = sql(`SELECT blob_pathname FROM public.diseno_files WHERE id = ${q(id)}`);
  expect(pathname.startsWith(`diseno/${USERS.editor.id}/plano-`)).toBe(true);
  expect(await blobExists(pathname)).toBe(true);

  // The thumbnail loads through the app, not from the store's URL.
  await page.getByRole("button", { name: "Ver archivos (1)" }).click();
  const thumbnail = page.getByRole("img", { name: filename });
  await expect(thumbnail).toHaveAttribute("src", `/api/upload/${id}`);
  await expect
    .poll(() => thumbnail.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)))
    .toBe(1);
  await page.getByRole("button", { name: "Cerrar" }).click();

  await walkToEndAndSave(page);
  const row = sheetRow(page, descripcion);
  await expect(row).toBeVisible();

  // Deleting the sheet deletes its file: row and blob.
  const removal = fileDeleteResponse(page, id);
  await row.getByTitle("Eliminar").click();
  expect((await removal).kept).toBeUndefined();
  expect(count(`SELECT count(*) FROM public.diseno_files WHERE id = ${q(id)}`)).toBe(0);
  await expect.poll(() => blobExists(pathname)).toBe(false);
});
