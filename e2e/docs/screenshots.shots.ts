import { test, expect, type Page } from "@playwright/test";
import { sheetRow } from "../helpers";

// Screenshots for README.md and docs/, from the demo data in
// supabase/demo/seed.sql. Run with `npm run docs:screenshots`.

const PASSWORD = "demo-local-password";
// Wizard steps slide in (up to 500 ms); let them and the draft autosave settle.
async function shot(page: Page, name: string, fullPage = false) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(900);
  await page.screenshot({ path: `docs/images/${name}.png`, fullPage });
}

async function fillHeaderAndPreparacion(page: Page) {
  await page.locator("#descripcion").fill("WINDSHIELD VOLKSWAGEN CRAFTER 2017-2024");
  await page.locator("#claveExterna").fill("5120");
  await page.locator('input[type="checkbox"][value="5"]').check();
  await page.locator("#tolerancia").fill("0.5");
  await page.locator('input[type="radio"][value="original"]').check();
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test("sign-in page", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("#login-email")).toBeVisible();
  await shot(page, "login");
});

test.describe("editor", () => {
  test.beforeEach(({ page }) => signIn(page, "ana.garcia@demo.test"));

  test("sheet list", async ({ page }) => {
    await page.goto("/hojas-origen");
    await expect(sheetRow(page, "FW04491")).toBeVisible();
    await shot(page, "sheet-list-editor");
  });

  test("new sheet: header and first step", async ({ page }) => {
    await fillHeaderAndPreparacion(page);
    await shot(page, "wizard-preparacion", true);

    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.getByText("Paso 2 de 9")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, "wizard-diseno", true);
  });

  test("review before saving", async ({ page }) => {
    await fillHeaderAndPreparacion(page);
    const finalizar = page.getByRole("button", { name: "Finalizar" });
    for (let i = 0; i < 12 && !(await finalizar.isVisible()); i++) {
      await page.getByRole("button", { name: "Siguiente" }).click();
    }
    await finalizar.click();
    await expect(page.getByRole("button", { name: "Guardar", exact: true })).toBeVisible();
    await shot(page, "wizard-review");
  });

  test("sheet summary", async ({ page }) => {
    await page.goto("/hojas-origen");
    await sheetRow(page, "RS00170YP").getByTitle("Ver resumen").click();
    await expect(page.getByText("Resumen — Hoja de Origen")).toBeVisible();
    await shot(page, "sheet-summary");
  });
});

test("QA: sheet list with verification", async ({ page }) => {
  await signIn(page, "carmen.qa@demo.test");
  await page.goto("/hojas-origen");
  await expect(sheetRow(page, "FW04491")).toBeVisible();
  await shot(page, "sheet-list-qa");
});

test("viewer: read-only list", async ({ page }) => {
  await signIn(page, "consulta@demo.test");
  await page.goto("/hojas-origen");
  await expect(sheetRow(page, "FW04491")).toBeVisible();
  await shot(page, "sheet-list-viewer");
});
