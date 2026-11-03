import { expect, test } from "@playwright/test";

// KRB-277: three public guides and their list. Each guide has its canonical
// address, its Article structured data, and links to its use-case page and to
// sign-up. The list sends readers who want to learn the app to the user guide.

const GUIDES = [
  {
    url: "/fr/ressources/plan-rapport-audit",
    title: "Plan type d'un rapport d'audit",
    solution: "/fr/solutions/rapport-d-audit",
  },
  {
    url: "/fr/ressources/rapport-evaluation-projet",
    title: "Rédiger un rapport d'évaluation de projet",
    solution: "/fr/solutions/rapport-d-evaluation",
  },
  {
    url: "/fr/ressources/consolider-livrables-experts",
    title: "Consolider les livrables de plusieurs experts en un seul rapport",
    solution: "/fr/solutions/rapport-d-etude",
  },
];

type Graph = { "@graph": Array<Record<string, unknown>> };

test("the list opens signed out and links to the guides and to the user guide", async ({ page }) => {
  await page.goto("/fr/ressources");
  await expect(page).toHaveURL("/fr/ressources");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guides pour rédiger vos rapports");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/fr\/ressources$/);

  const main = page.getByRole("main");
  for (const { url, title } of GUIDES) {
    await expect(main.getByRole("link", { name: new RegExp(`^${title}`) })).toHaveAttribute("href", url);
  }
  await expect(main.getByRole("link", { name: "guide d'utilisation", exact: true })).toHaveAttribute(
    "href",
    "/fr/guide",
  );

  await main.getByRole("link", { name: /^Rédiger un rapport d'évaluation de projet/ }).click();
  await expect(page).toHaveURL("/fr/ressources/rapport-evaluation-projet");
});

for (const { url, title, solution } of GUIDES) {
  test(`${url} opens signed out with its structured data and its links`, async ({ page }) => {
    await page.goto(url);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${url}$`));

    const json = await page.locator('script[type="application/ld+json"]').textContent();
    const graph = JSON.parse(json ?? "{}") as Graph;
    expect(graph["@graph"].map((node) => node["@type"])).toEqual(["Organization", "Article"]);
    const article = graph["@graph"][1];
    expect(article?.headline).toBe(title);
    expect(article?.url).toMatch(new RegExp(`${url}$`));
    expect(article?.datePublished).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // The page shows the publication date the structured data gives.
    await expect(page.locator(`time[datetime="${String(article?.datePublished)}"]`)).toBeVisible();

    const main = page.getByRole("main");
    await expect(main.locator(`a[href="${solution}"]`)).toBeVisible();
    await expect(main.getByRole("link", { name: "créez un compte", exact: true })).toHaveAttribute(
      "href",
      "/fr/inscription",
    );
    await expect(main.getByRole("link", { name: "Essayer gratuitement" })).toHaveAttribute(
      "href",
      "/fr/inscription",
    );
    await expect(main.getByRole("link", { name: "Tous les guides" })).toHaveAttribute(
      "href",
      "/fr/ressources",
    );
  });
}

test("the sitemap lists the list and the three guides", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.status()).toBe(200);
  const xml = await response.text();
  for (const url of ["/fr/ressources", ...GUIDES.map((guide) => guide.url)]) {
    expect(xml).toContain(`${url}</loc>`);
  }
});

test("the footer links to the list, apart from the user guide", async ({ page }) => {
  await page.goto("/fr");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Guide d'utilisation", exact: true })).toHaveAttribute(
    "href",
    "/fr/guide",
  );
  const resources = footer.getByRole("link", { name: "Ressources", exact: true });
  await expect(resources).toHaveAttribute("href", "/fr/ressources");

  await resources.click();
  await expect(page).toHaveURL("/fr/ressources");
});

test("an unknown guide is a 404", async ({ request }) => {
  const response = await request.get("/fr/ressources/inconnu");
  expect(response.status()).toBe(404);
});
