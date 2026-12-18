import { test, expect, type Page } from "@playwright/test";
import { acceptDialogs, enabledCheckboxes, insertSheet, q, sheetRow } from "./helpers";
import { authFile, PASSWORD, USERS } from "./users";
import { sql } from "./local-supabase";

function createSheet() {
  const id = `INTEGRITY-${crypto.randomUUID()}`;
  insertSheet({ id, rhinoCode: id, ownerId: USERS.editor.id, ownerEmail: USERS.editor.email });
  return id;
}

async function edit(page: Page, id: string) {
  acceptDialogs(page);
  await page.goto("/hojas-origen");
  await sheetRow(page, id).getByTitle("Editar").click();
  await expect(page.locator("#descripcion")).toHaveValue(`Hoja ${id}`);
}

const finish = (page: Page) => page.getByRole("button", { name: "Finalizar" });
const save = (page: Page) => page.getByRole("button", { name: "Guardar", exact: true });

async function review(page: Page, description: string) {
  await page.locator("#descripcion").fill(description);
  await page.getByRole("button", { name: /Observaciones/ }).click();
  await finish(page).click();
  await expect(save(page)).toBeVisible();
}

test.describe("editing", () => {
  test.use({ storageState: authFile("editor") });

  test("two rapid save clicks submit a new sheet only once", async ({ page }) => {
    const description = `Guardado doble ${crypto.randomUUID()}`;
    let inserts = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname.endsWith("/origin_sheets")) {
        inserts++;
      }
    });

    await page.goto("/");
    await review(page, description);
    await save(page).evaluate((button: HTMLButtonElement) => {
      button.click();
      button.click();
    });
    await page.waitForURL("**/hojas-origen");
    await expect(sheetRow(page, description)).toHaveCount(1);
    expect(inserts).toBe(1);
  });

  test("opening another edit cannot redirect a save or clear the other tab's draft", async ({ page, context }) => {
    const a = createSheet();
    const b = createSheet();
    await edit(page, a);
    await review(page, "Desde A");
    const second = await context.newPage();
    await edit(second, b);
    await second.locator("#descripcion").fill("B sin guardar");
    await save(page).click();
    await page.waitForURL("**/hojas-origen");
    expect(sql(`SELECT descripcion FROM origin_sheets WHERE id=${q(a)}`)).toBe("Desde A");
    expect(sql(`SELECT descripcion FROM origin_sheets WHERE id=${q(b)}`)).toBe(`Hoja ${b}`);
    await second.reload();
    await expect(second.locator("#descripcion")).toHaveValue("B sin guardar");
    await review(second, "Desde B");
    await save(second).click();
    await second.waitForURL("**/hojas-origen");
    expect(sql(`SELECT descripcion FROM origin_sheets WHERE id=${q(b)}`)).toBe("Desde B");
  });

  test("starting a new sheet in a duplicate tab leaves the first edit intact", async ({ page }) => {
    const id = createSheet();
    await edit(page, id);
    await page.locator("#descripcion").fill("Solo en la original");
    const duplicate = page.waitForEvent("popup");
    await page.evaluate(() => { window.open("/hojas-origen", "_blank"); });
    const other = await duplicate;
    await other.getByRole("link", { name: "Nueva Hoja de Origen" }).click();
    await expect(other.locator("#descripcion")).toHaveValue("");
    await page.reload();
    await expect(page.locator("#descripcion")).toHaveValue("Solo en la original");
    await expect(page.getByRole("heading", { name: "Editar Hoja de Origen" })).toBeVisible();
  });

  test("a stale edit keeps its draft and cannot overwrite a newer revision", async ({ page }) => {
    const id = createSheet();
    await edit(page, id);
    await review(page, "Borrador anterior");
    sql(`UPDATE origin_sheets SET descripcion='Más reciente' WHERE id=${q(id)}`);
    await save(page).click();
    await expect(page.getByText(/Conservamos tu borrador/)).toBeVisible();
    expect(sql(`SELECT descripcion FROM origin_sheets WHERE id=${q(id)}`)).toBe("Más reciente");
    await page.reload();
    await expect(page.locator("#descripcion")).toHaveValue("Borrador anterior");
  });

  test("a second tab starts independently and the same editor can recover a closed draft", async ({ page, context }) => {
    await page.goto("/");
    await page.locator("#descripcion").fill("Primer borrador");
    await page.getByRole("button", { name: "Siguiente" }).click();
    const other = await context.newPage();
    await other.goto("/");
    await expect(other.locator("#descripcion")).toHaveValue("");
    await other.locator("#descripcion").fill("Segundo borrador");
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto("/");
    await expect(reopened.locator("#descripcion")).toHaveValue("Primer borrador");
    await expect(reopened.getByText("Paso 2 de 9")).toBeVisible();
  });

  test("clearing a batch cancels the active request and the queued files", async ({ page }) => {
    acceptDialogs(page);
    await page.goto("/");
    await page.getByRole("button", { name: "Siguiente" }).click();
    let requests = 0;
    const hold = Promise.withResolvers<void>();
    await page.route("**/api/upload", async (route) => {
      requests++;
      await hold.promise;
      await route.fulfill({ status: 503, json: { error: "test" } });
    });
    const started = page.waitForRequest((r) => r.url().endsWith("/api/upload"));
    await page.locator('input[type="file"]').setInputFiles(["a.txt", "b.txt"].map((name) => ({
      name, mimeType: "text/plain", buffer: Buffer.from("test"),
    })));
    await started;
    await page.getByRole("button", { name: "Limpiar" }).click();
    hold.resolve();
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.getByRole("button", { name: /Ver archivos/ })).toHaveCount(0);
    await review(page, "Otro borrador");
    await expect(page.getByText("Sin archivos")).toBeVisible();
    expect(requests).toBe(1);
  });

  test("pending, failed and interrupted uploads must be resolved before review", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Siguiente" }).click();
    const hold = Promise.withResolvers<void>();
    await page.route("**/api/upload", async (route) => {
      await hold.promise;
      await route.fulfill({ status: 503, json: { error: "test" } });
    });
    const request = page.waitForRequest((r) => r.url().endsWith("/api/upload"));
    const picker = page.locator('input[type="file"]');
    await expect(picker).toHaveAttribute("accept", /\.pdf/);
    await picker.setInputFiles([
      { name: "one.PDF", mimeType: "", buffer: Buffer.from("%PDF-1.4") },
      { name: "two.txt", mimeType: "text/plain", buffer: Buffer.from("test") },
    ]);
    await request;
    await expect(page.getByRole("button", { name: "Ver archivos (2)" })).toBeVisible();
    await page.getByRole("button", { name: /Observaciones/ }).click();
    await expect(finish(page)).toBeDisabled();
    hold.resolve();
    await expect(page.getByText(/Hay archivos con error/)).toBeVisible({ timeout: 10000 });
    await expect(finish(page)).toBeDisabled();
    await page.reload();
    await expect(finish(page)).toBeDisabled();
    await expect(page.getByText(/Se interrumpió la carga de one\.PDF, two\.txt/)).toBeVisible();
    await page.getByRole("button", { name: "Descartar cargas interrumpidas" }).click();
    await expect(finish(page)).toBeEnabled();
  });
});

test.describe("verification", () => {
  test.use({ storageState: authFile("qa") });
  test("an edit between the QA read and write is also caught", async ({ page }) => {
    const id = createSheet();
    await page.goto("/hojas-origen");
    const row = sheetRow(page, id);
    await expect(row).toBeVisible();
    await page.route("**/rest/v1/origin_sheets?*", async (route) => {
      if (route.request().method() === "PATCH") {
        sql(`UPDATE origin_sheets SET descripcion='Cambio simultáneo' WHERE id=${q(id)}`);
      }
      await route.continue();
    });
    await enabledCheckboxes(row).click();
    await expect(page.getByText(/La hoja cambió/)).toBeVisible();
    expect(sql(`SELECT descripcion, data->'metadata'->'verificadoPor' FROM origin_sheets WHERE id=${q(id)}`))
      .toBe("Cambio simultáneo|null");
  });

  test("QA must reload before verifying a changed sheet", async ({ page }) => {
    const id = createSheet();
    await page.goto("/hojas-origen");
    const row = sheetRow(page, id);
    await expect(row).toBeVisible();
    sql(`UPDATE origin_sheets SET descripcion='Nueva versión' WHERE id=${q(id)}`);
    await enabledCheckboxes(row).click();
    await expect(page.getByText(/La hoja cambió/)).toBeVisible();
    expect(sql(`SELECT data->'metadata'->'verificadoPor' FROM origin_sheets WHERE id=${q(id)}`)).toBe("null");
    await page.reload();
    await expect(row).toContainText("Nueva versión");
    await enabledCheckboxes(row).click();
    await expect(row).toContainText(USERS.qa.email);
  });
});

test("sign-out followed by another editor's login does not restore private drafts", async ({ page }) => {
  async function login(email: string) {
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(PASSWORD);
    await page.getByRole("button", { name: "Iniciar sesión" }).click();
    await page.waitForURL((url) => url.pathname === "/");
  }
  await page.goto("/login");
  await login(USERS.editor2.email);
  await page.locator("#descripcion").fill("Privado");
  await page.locator("#tolerancia").fill("0.5");
  await page.getByRole("button", { name: "Siguiente" }).click();
  await page.getByLabel("User menu").click();
  await page.getByText("Cerrar Sesión").click();
  await page.waitForURL("**/login");
  await login(USERS.editor.email);
  await expect(page.locator("#descripcion")).toHaveValue("");
  await expect(page.locator("#tolerancia")).toHaveValue("");
  await expect(page.getByText("Paso 1 de 9")).toBeVisible();
});
