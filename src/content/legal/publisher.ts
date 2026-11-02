// Facts about the publisher and seller of KolabReport, shared by every legal
// page. Change them here only. Source: the KRB-159 brief and the group's
// entities page.

export const PUBLISHER = {
  name: "Mocktar Technologies",
  legalForm: "Établissement",
  address: "C 1357 Houeyiho, 07BP91 Cotonou, République du Bénin",
  rccm: "COTONOU N° RB/COT/26 A 119654",
  ifu: "1200900488800",
  cnss: "12009004888001",
  email: "support@mocktar.com",
  /** The same number on every directory listing (KRB-263). */
  phone: "+229 01 69 70 62 86",
  director: "Mocktar Adjibade Tairou",
  website: "https://mocktar.com",
  entitiesPage: "https://mocktar.com/fr/legal/entities",
} as const;

/**
 * Public profiles that are live (KRB-263). Search engines read them as
 * `sameAs` in the structured data, which ties each profile to the site. Add a
 * listing here once its address is public and stable.
 */
export const PROFILES = {
  /** Mocktar Technologies, the company. */
  publisher: ["https://www.linkedin.com/company/mocktar-technologies/"],
  /** KolabReport, a Showcase page of the company page. */
  product: ["https://www.linkedin.com/showcase/kolabreport/"],
} as const;

/** Sister company in the United States. It supports engineering and is not the seller for FCFA customers. */
export const GROUP_COMPANY = {
  name: "Mocktar Technologies LLC",
  address: "4736 Black Forest Dr, Greensboro, NC 27405, États-Unis",
} as const;

/** The support address as a rich text link. */
export const SUPPORT_EMAIL = `[${PUBLISHER.email}](mailto:${PUBLISHER.email})`;

/** The phone number as a rich text link that opens the phone app. No-break spaces keep it on one line. */
export const SUPPORT_PHONE = `[${PUBLISHER.phone.replaceAll(" ", "\u00a0")}](tel:${PUBLISHER.phone.replaceAll(" ", "")})`;
