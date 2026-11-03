import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { PublicPageShell } from "@/components/landing/public-page-shell";
import { GUIDE_PATH } from "@/content/guide/pages";
import { RESOURCES, resourcePath } from "@/content/resources/pages";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";

const linkClass =
  "rounded-sm font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * /fr/ressources (KRB-277): the list of guides. It points readers who want to
 * learn the app to the user guide, a separate page.
 */
export async function ResourceIndex({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "Resources" });

  return (
    <PublicPageShell locale={locale}>
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-muted-foreground">{t("eyebrow")}</p>
        <h1 className="mt-3 text-h1 text-foreground">{t("title")}</h1>
        <p className="mt-4 text-lead text-muted-foreground">{t("lead")}</p>
        <p className="mt-4 text-muted-foreground">
          {t.rich("userGuide", {
            link: (chunks) => (
              <Link href={GUIDE_PATH} prefetch={false} className={linkClass}>
                {chunks}
              </Link>
            ),
          })}
        </p>
      </header>

      <ul className="mt-12 grid gap-4 sm:mt-16 md:grid-cols-3">
        {RESOURCES.map((resource) => (
          <li key={resource.slug}>
            <Link
              href={resourcePath(resource.slug)}
              className="surface-feature group flex h-full flex-col justify-between gap-6 rounded-[28px] border p-6 transition-colors hover:border-foreground/30"
            >
              {/* A heading per guide, for screen readers that list them. Block content is allowed in a link. */}
              <div>
                <h2 className="text-h3 text-foreground">{resource.title}</h2>
                <p className="mt-2 text-muted-foreground">{resource.summary}</p>
              </div>
              <ArrowRight
                aria-hidden="true"
                className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          </li>
        ))}
      </ul>
    </PublicPageShell>
  );
}
