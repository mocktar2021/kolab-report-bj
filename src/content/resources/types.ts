import type { LegalBlock, RichText } from "@/content/legal/types";
import type { UseCaseSlug } from "@/content/use-cases/pages";

/**
 * The guides of /fr/ressources (KRB-277): short articles that answer what
 * buyers search for before they look for a tool. They use the rich text and
 * the blocks of the legal texts: [label](href), **bold**, lists and tables.
 */

/** A part of a guide, under its own H2. */
export type ResourceSection = {
  /** Anchor of the part (/fr/ressources/plan-rapport-audit#resume). Never rename one once published. */
  id: string;
  title: string;
  body: LegalBlock[];
};

export type Resource = {
  /** Last part of the path: /ressources/<slug>. */
  slug: string;
  /** The title tag, before " · KolabReport". */
  metaTitle: string;
  metaDescription: string;
  /** The H1, also the headline of the Article structured data. */
  title: string;
  /** One line under the link on the index page. */
  summary: string;
  /** The paragraph under the H1. */
  lead: RichText;
  /** First publication and last change of the text (YYYY-MM-DD). */
  publishedAt: string;
  updatedAt: string;
  /** The use-case page the closing paragraph links to. */
  solution: UseCaseSlug;
  sections: ResourceSection[];
  /** What KolabReport does for this job, with links to the use-case page and to sign-up. */
  closing: RichText[];
};
