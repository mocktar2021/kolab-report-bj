import { devices, expect, test } from "@playwright/test";

// KRB-48: quick check that the public pages load in French.
test("landing page loads in French", async ({ page }) => {
  await page.goto("/fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Une section par expert.");
  await expect(page.getByRole("link", { name: "Se connecter" }).first()).toBeVisible();
  // New visitors start the free trial from the hero, not sign-in (KRB-286).
  const trial = page.getByRole("link", { name: "Commencer l'essai gratuit" }).first();
  await expect(trial).toBeVisible();
  await expect(trial).toHaveAttribute("href", "/fr/inscription");
});

test("sign-in page loads", async ({ page }) => {
  await page.goto("/fr/connexion");
  await expect(page).toHaveTitle(/Connexion/);
  await expect(page.getByLabel("Adresse e-mail")).toBeVisible();
});

test("PWA manifest and service worker are served", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).lang).toBe("fr");
  expect((await request.get("/sw.js")).ok()).toBe(true);
});

test("the favicon and the app icons are served", async ({ page, request }) => {
  await page.goto("/fr");
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute(
    "href",
    "/icons/icon.svg",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/icons/apple-touch-icon.png",
  );

  for (const path of [
    "/favicon.ico",
    "/icons/icon.svg",
    "/icons/icon-192.png",
    "/icons/icon-maskable-512.png",
  ]) {
    const response = await request.get(path);
    expect(response.ok(), path).toBe(true);
  }
});

test("the root redirects to /fr", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/fr$/);
});

test("public pages send the security headers and break no CSP rule", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("Content Security Policy")) {
      violations.push(message.text());
    }
  });

  const response = await page.goto("/fr");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  await page.goto("/fr/connexion");
  await page.goto("/fr/inscription");

  expect(violations).toEqual([]);
});

test.describe("Android landing navigation", () => {
  test.use({
    userAgent: devices["Pixel 7"].userAgent,
    viewport: { width: 320, height: 740 },
    isMobile: true,
    hasTouch: true,
    javaScriptEnabled: false,
  });

  test("touch opens and closes public links without JavaScript", async ({ page }) => {
    await page.goto("/fr");
    const nav = page.getByRole("navigation", { name: "Navigation principale" });
    const toggle = nav.locator("summary").filter({ hasText: "Menu principal" });
    const prices = nav.getByRole("link", { name: "Tarifs", exact: true });

    await expect(toggle).toBeVisible();
    await expect(prices).toBeHidden();
    await toggle.tap();
    await expect(prices).toBeVisible();
    await expect(nav.getByRole("link", { name: "Fonctionnalités", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Questions fréquentes", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Se connecter", exact: true })).toHaveAttribute(
      "href",
      "/fr/connexion",
    );
    const bounds = await toggle.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect((bounds?.x ?? 320) + (bounds?.width ?? 0)).toBeLessThanOrEqual(320);
    await toggle.tap();
    await expect(prices).toBeHidden();
    await toggle.tap();
    await prices.tap();
    await expect(page).toHaveURL(/\/fr\/tarifs$/);
  });
});

test("a mobile section link closes the menu and goes to the section", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fr");
  const nav = page.getByRole("navigation", { name: "Navigation principale" });
  const toggle = nav.locator("summary").filter({ hasText: "Menu principal" });
  await toggle.click();
  const faq = nav.getByRole("link", { name: "Questions fréquentes", exact: true });
  await expect(faq).toBeVisible();
  await faq.focus();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await toggle.click();
  await faq.click();
  await expect(page).toHaveURL(/#faq$/);
  await expect(faq).toBeHidden();
});
