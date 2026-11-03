import { expect, test } from "@playwright/test";

// KRB-262: one public page per kind of report, linked from the landing page
// and the footer, each with its example plan, a guide screenshot and the trial
// button. KRB-281: each page links to the guide of /fr/ressources that links
// to it.

const PAGES = [
  {
    url: "/fr/solutions/rapport-d-audit",
    link: "Rapports d'audit",
    section: "Systèmes d'information",
    guide: "/fr/ressources/plan-rapport-audit",
  },
  {
    url: "/fr/solutions/rapport-d-evaluation",
    link: "Rapports d'évaluation",
    section: "Efficience",
    guide: "/fr/ressources/rapport-evaluation-projet",
  },
  {
    url: "/fr/solutions/rapport-d-etude",
    link: "Rapports d'études",
    section: "Étude technique",
    guide: "/fr/ressources/consolider-livrables-experts",
  },
];

for (const { url, section, guide } of PAGES) {
  test(`${url} opens signed out with its plan, screenshot, guide and trial button`, async ({ page }) => {
    await page.goto(url);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${url}$`));
    await expect(page.getByText(section, { exact: true })).toBeVisible();

    const screenshot = page.getByRole("figure").getByRole("img");
    await expect(screenshot).toBeVisible();
    await expect(screenshot).toHaveJSProperty("complete", true);
    expect(await screenshot.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    await expect(
      page.getByRole("navigation", { name: "Pour aller plus loin" }).getByRole("link"),
    ).toHaveAttribute("href", guide);

    await expect(
      page.getByRole("main").getByRole("link", { name: "Essayer gratuitement" }).first(),
    ).toHaveAttribute("href", "/fr/inscription");
  });
}

test("a use-case page and its guide link to each other", async ({ page }) => {
  await page.goto("/fr/solutions/rapport-d-audit");
  await page.getByRole("navigation", { name: "Pour aller plus loin" }).getByRole("link").click();
  await expect(page).toHaveURL("/fr/ressources/plan-rapport-audit");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plan type d'un rapport d'audit");
  await expect(page.getByRole("main").locator('a[href="/fr/solutions/rapport-d-audit"]')).toBeVisible();
});

test("the landing page and the footer link to the three pages", async ({ page }) => {
  await page.goto("/fr");
  const cards = page.getByRole("region", { name: /Pour vos rapports d'audit/ });
  for (const { url, link } of PAGES) {
    await expect(cards.getByRole("link", { name: new RegExp(`^${link}`) })).toHaveAttribute("href", url);
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: link, exact: true }),
    ).toHaveAttribute("href", url);
  }

  await cards.getByRole("link", { name: /^Rapports d'évaluation/ }).click();
  await expect(page).toHaveURL("/fr/solutions/rapport-d-evaluation");
});

test("an unknown use case is a 404", async ({ request }) => {
  const response = await request.get("/fr/solutions/inconnu");
  expect(response.status()).toBe(404);
});
