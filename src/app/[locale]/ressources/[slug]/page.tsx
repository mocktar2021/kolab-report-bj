import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { ResourcePage } from "@/components/resources/resource-page";
import { findResource, RESOURCES, resourcePath } from "@/content/resources/pages";
import type { Locale } from "@/i18n/routing";
import { publicPageMetadata } from "@/lib/seo/metadata";

// One public page per guide (KRB-277), prerendered at build time like the
// use-case pages. Any other slug is a 404.
type Props = { params: Promise<{ locale: Locale; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return RESOURCES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const resource = findResource(slug);
  if (!resource) return {};
  return publicPageMetadata({
    locale,
    path: resourcePath(resource.slug),
    title: resource.metaTitle,
    description: resource.metaDescription,
  });
}

export default async function ResourceRoute({ params }: Props) {
  const { locale, slug } = await params;
  const resource = findResource(slug);
  if (!resource) notFound();
  setRequestLocale(locale);
  return <ResourcePage resource={resource} locale={locale} />;
}
