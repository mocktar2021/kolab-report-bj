import { getFormatter, getTranslations } from "next-intl/server";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PublicPageShell } from "@/components/landing/public-page-shell";
import { LegalBlocks, Rich } from "@/components/legal/legal-blocks";
import { TrialCta } from "@/components/use-cases/trial-cta";
import { RESOURCES, RESOURCES_PATH, resourcePath, type ResourceEntry } from "@/content/resources/pages";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { JsonLd } from "@/lib/seo/json-ld";
import { resourceJsonLd } from "@/lib/seo/structured-data";

// A guide of /fr/ressources (KRB-277): the article, what KolabReport does for
// that job, the trial band and the other guides. The text is in
// src/content/resources/pages.ts. Server only, like the user guide.

/** Anchor of the closing part, the same on every guide. */
const CLOSING_ID = "avec-kolabreport";

const tocLinkClass =
  "-ml-px block rounded-r-md border-l border-transparent py-1.5 pl-4 pr-2 text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export async function ResourcePage({ resource, locale }: { resource: ResourceEntry; locale: Locale }) {
  const [t, format] = await Promise.all([
    getTranslations({ locale, namespace: "Resources.article" }),
    getFormatter({ locale }),
  ]);
  // The dates the structured data gives, as the reader sees them. Noon UTC,
  // so the day stays the same in any time zone.
  const dateValues = (day: string) => ({
    date: format.dateTime(new Date(`${day}T12:00:00Z`), "long"),
    time: (chunks: React.ReactNode) => <time dateTime={day}>{chunks}</time>,
  });
  const others = RESOURCES.filter((other) => other.slug !== resource.slug);
  const parts = [
    ...resource.sections.map(({ id, title }) => ({ id, title })),
    { id: CLOSING_ID, title: t("closingTitle") },
  ];

  return (
    <PublicPageShell locale={locale}>
      <JsonLd data={resourceJsonLd(resource, locale)} />
      <header className="max-w-3xl">
        <Link
          href={RESOURCES_PATH}
          className="inline-flex items-center gap-1.5 rounded py-1 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("back")}
        </Link>
        <p className="mt-6 text-sm font-medium text-muted-foreground">{t("eyebrow")}</p>
        <h1 className="mt-3 text-h1 text-foreground">{resource.title}</h1>
        <p className="mt-4 text-lead text-muted-foreground">
          <Rich text={resource.lead} />
        </p>
        <p className="mt-4 text-small text-muted-foreground">
          {t.rich("published", dateValues(resource.publishedAt))}
          {resource.updatedAt !== resource.publishedAt ? (
            <> · {t.rich("updated", dateValues(resource.updatedAt))}</>
          ) : null}
        </p>
      </header>

      {/* minmax(0, 1fr): a wide table scrolls in its own box instead of widening the page. */}
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-10 lg:mt-16 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        <nav
          aria-labelledby="sommaire-titre"
          className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto"
        >
          <h2 id="sommaire-titre" className="font-sans text-sm font-medium text-foreground">
            {t("toc")}
          </h2>
          <ol className="mt-3 space-y-0.5 border-l">
            {parts.map((part) => (
              <li key={part.id}>
                <a href={`#${part.id}`} className={tocLinkClass}>
                  {part.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="max-w-3xl space-y-14 text-body text-foreground">
          {resource.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              aria-labelledby={`${section.id}-titre`}
              className="scroll-mt-24"
            >
              <h2 id={`${section.id}-titre`} className="text-h2 text-foreground">
                {section.title}
              </h2>
              <div className="mt-5">
                <LegalBlocks blocks={section.body} />
              </div>
            </section>
          ))}
          <section id={CLOSING_ID} aria-labelledby={`${CLOSING_ID}-titre`} className="scroll-mt-24">
            <h2 id={`${CLOSING_ID}-titre`} className="text-h2 text-foreground">
              {t("closingTitle")}
            </h2>
            <div className="mt-5">
              <LegalBlocks blocks={resource.closing} />
            </div>
          </section>
        </article>
      </div>

      <TrialCta />

      <nav aria-labelledby="autres-guides" className="mt-20">
        <h2 id="autres-guides" className="text-h3 text-foreground">
          {t("othersTitle")}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {others.map((other) => (
            <li key={other.slug}>
              <Link
                href={resourcePath(other.slug)}
                className="surface-card group flex h-full items-start justify-between gap-4 rounded-2xl border p-5 transition-colors hover:border-foreground/30"
              >
                <span>
                  <span className="block font-medium text-foreground">{other.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">{other.summary}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </PublicPageShell>
  );
}
