import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ResourceIndex } from "@/components/resources/resource-index";
import { RESOURCES_PATH } from "@/content/resources/pages";
import type { Locale } from "@/i18n/routing";
import { publicPageMetadata } from "@/lib/seo/metadata";

// The list of guides (KRB-277). Public and prerendered at build time, like
// the user guide: signed-in users read it too.
type Props = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Resources" });
  return publicPageMetadata({
    locale,
    path: RESOURCES_PATH,
    title: t("metaTitle"),
    description: t("metaDescription"),
  });
}

export default async function ResourcesRoute({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ResourceIndex locale={locale} />;
}
