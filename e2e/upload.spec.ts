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

// Minimal one-page PDF. Only its bytes are tested, through the private download route.
const pdfObjects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 72 72] >>",
];
let pdf = "%PDF-1.4\n";
const offsets = pdfObjects.map((object, index) => {
  const offset = pdf.length;
  pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  return offset;
});
const xrefOffset = pdf.length;
pdf += "xref\n0 4\n0000000000 65535 f \n";
for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
pdf += `trailer\n<< /Root 1 0 R /Size 4 >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

for (const { extension, mimeType, buffer } of [
  { extension: "png", mimeType: "image/png", buffer: PNG },
  { extension: "pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) },
]) {
  test(`uploads, serves and deletes a ${extension} design file`, async ({ page }) => {
    const stamp = `${RUN_TAG}-${Date.now()}`;
    const descripcion = `E2E subida ${stamp}`;
    const filename = `plano-${stamp}.${extension}`;

    await page.goto("/");
    await page.locator("#descripcion").fill(descripcion);
    await page.locator("#claveExterna").fill(`SUBIDA-${stamp}`);
    await page.getByRole("button", { name: "Siguiente" }).click(); // Diseño

    const completed = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().endsWith("/api/upload/complete"),
    );
    await page.locator('input[type="file"]').setInputFiles({ name: filename, mimeType, buffer });
    const complete = await completed;
    expect(complete.status()).toBe(200);
    const { id } = (await complete.json()) as { id: string };

    const pathname = sql(`SELECT blob_pathname FROM public.diseno_files WHERE id = ${q(id)}`);
    expect(pathname.startsWith(`diseno/${USERS.editor.id}/plano-`)).toBe(true);
    expect(await blobExists(pathname)).toBe(true);

    await page.getByRole("button", { name: "Ver archivos (1)" }).click();
    if (extension === "pdf") {
      const download = page.getByRole("link", { name: filename });
      await expect(download).toHaveAttribute("href", `/api/upload/${id}`);
      const response = await page.request.get(`/api/upload/${id}`);
      expect(response.ok()).toBe(true);
      expect(response.headers()["content-type"]).toBe("application/pdf");
      expect(response.headers()["content-disposition"]).toMatch(/^attachment;/);
      expect(await response.body()).toEqual(buffer);
      expect(sql(`SELECT file_type FROM public.diseno_files WHERE id = ${q(id)}`)).toBe("pdf");
    } else {
      const thumbnail = page.getByRole("img", { name: filename });
      await expect(thumbnail).toHaveAttribute("src", `/api/upload/${id}`);
      await expect
        .poll(() => thumbnail.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)))
        .toBe(1);
    }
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
}
