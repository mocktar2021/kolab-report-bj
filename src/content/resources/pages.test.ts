// @vitest-environment node
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import messages from "../../../messages/fr.json";
import { GUIDE_PATH } from "@/content/guide/pages";
import { LEGAL_PAGES } from "@/content/legal/pages";
import { linkTarget, parseRichText } from "@/content/legal/rich-text";
import { solutionPath, USE_CASES } from "@/content/use-cases/pages";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@/lib/seo/copy";
import { INDEXED_PATHS } from "@/lib/seo/site";
import { findResource, RESOURCES, RESOURCES_PATH, resourcePath } from "./pages";

// Static checks of the guides (KRB-277): in the sitemap, titles that fit the
// results, a length worth reading, a closing paragraph that leads to the
// use-case page and to sign-up, links a signed-out reader can open, and the
// French spacing and dashes the writing rules ask for.

const t = createTranslator({ locale: "fr", messages });

function allText(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allText);
  if (value && typeof value === "object") return Object.values(value).flatMap(allText);
  return [];
}

/** Words of the article, marks and link targets left out. */
function wordCount(texts: string[]): number {
  return texts
    .join(" ")
    .replace(/\]\([^)]*\)|\*\*|\[/g, " ")
    .split(/\s+/)
    .filter((word) => /[\p{L}\d]/u.test(word)).length;
}

function links(texts: string[]): string[] {
  return texts.flatMap((text) =>
    parseRichText(text).flatMap((token) => (token.kind === "link" ? [token.href] : [])),
  );
}

/** Pages a signed-out reader can open from a guide (public in src/proxy.ts). */
const PUBLIC_PAGES = new Set<string>([
  "/inscription",
  "/tarifs",
  GUIDE_PATH,
  RESOURCES_PATH,
  ...RESOURCES.map(({ slug }) => resourcePath(slug)),
  ...USE_CASES.map(({ slug }) => solutionPath(slug)),
  ...Object.values(LEGAL_PAGES),
]);

describe("guides", () => {
  it("have distinct slugs, all in the sitemap with their list", () => {
    const slugs = RESOURCES.map(({ slug }) => slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(INDEXED_PATHS).toContain(RESOURCES_PATH);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(INDEXED_PATHS).toContain(resourcePath(slug));
      expect(findResource(slug)?.slug).toBe(slug);
    }
    expect(findResource("inconnu")).toBeUndefined();
  });

  it("keep apart from the user guide", () => {
    expect(RESOURCES_PATH).not.toBe(GUIDE_PATH);
    expect(RESOURCES_PATH.startsWith(`${GUIDE_PATH}/`)).toBe(false);
  });

  it("list page fits what Google shows in full", () => {
    const title = t("Metadata.titleTemplate").replace("%s", t("Resources.metaTitle"));
    expect(title.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    expect(t("Resources.metaDescription").length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
  });

  it.each(RESOURCES)("$slug fits what Google shows in full", ({ metaTitle, metaDescription }) => {
    const title = t("Metadata.titleTemplate").replace("%s", metaTitle);
    expect(title.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    expect(metaDescription.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
  });

  it.each(RESOURCES)("$slug has 700 to 1,000 words before the closing paragraph", (resource) => {
    const words = wordCount([resource.lead, ...allText(resource.sections)]);
    expect(words).toBeGreaterThanOrEqual(700);
    expect(words).toBeLessThanOrEqual(1000);
  });

  it.each(RESOURCES)("$slug gives every part a unique, URL-safe anchor", ({ sections }) => {
    const ids = [...sections.map(({ id }) => id), "avec-kolabreport"];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it.each(RESOURCES)("$slug has valid dates that are not in the future", ({ publishedAt, updatedAt }) => {
    for (const day of [publishedAt, updatedAt]) {
      expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const date = new Date(`${day}T00:00:00Z`);
      expect(Number.isNaN(date.getTime())).toBe(false);
      expect(date.getTime()).toBeLessThanOrEqual(Date.now());
    }
    expect(updatedAt >= publishedAt).toBe(true);
  });

  it.each(RESOURCES)("$slug ends on its use-case page and on sign-up", ({ solution, closing }) => {
    expect(USE_CASES.map(({ slug }) => slug)).toContain(solution);
    expect(links([...closing])).toEqual(expect.arrayContaining([solutionPath(solution), "/inscription"]));
  });

  it.each(RESOURCES)("$slug links only to public pages", (resource) => {
    const broken = links(allText(resource)).filter((href) => {
      const target = linkTarget(href);
      return target?.kind !== "page" || !PUBLIC_PAGES.has(target.path);
    });
    expect(broken).toEqual([]);
  });

  it("leaves no unparsed mark in the text", () => {
    const leftovers = allText(RESOURCES).flatMap((text) =>
      parseRichText(text)
        .filter((token) => token.kind === "text" && /\]\(|\*\*|`/.test(token.text))
        .map((token) => token.text),
    );
    expect(leftovers).toEqual([]);
  });

  it("uses no em dash or en dash", () => {
    const texts = [...allText(RESOURCES), ...allText(messages.Resources)];
    expect(texts.filter((text) => /[\u2013\u2014\u2015]/.test(text))).toEqual([]);
  });

  it("puts a no-break space before : ; ? and ! as French does", () => {
    const texts = [...allText(RESOURCES), ...allText(messages.Resources)];
    expect(texts.filter((text) => / [:;?!]/.test(text))).toEqual([]);
  });
});
