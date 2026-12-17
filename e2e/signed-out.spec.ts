import { test, expect } from "@playwright/test";
import { USERS } from "./users";

test("signed out, every page leads to the login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText("Rhino Origin").first()).toBeVisible();

  await page.goto("/hojas-origen");
  await expect(page).toHaveURL(/\/login$/);
});

test("a wrong password shows the Spanish error", async ({ page }) => {
  await page.goto("/login");
  await page.locator("#login-email").fill(USERS.editor.email);
  await page.locator("#login-password").fill("not-the-password");
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("API routes need a session", async ({ request }) => {
  const response = await request.get("/api/products/search?q=abc", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toMatch(/\/login$/);
});

test("security headers are sent", async ({ request }) => {
  const headers = (await request.get("/login")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
});
