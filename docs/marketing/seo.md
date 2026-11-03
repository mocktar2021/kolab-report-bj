# SEO

How kolabreport.com shows up on Google and Bing, and what to keep up to date. Epic KRB-257. Free tools only.

## What the app does (KRB-258)

| Piece | Where | What it does |
| --- | --- | --- |
| `/robots.txt` | `src/app/robots.ts` | Production: crawlers may read the public pages, not the signed-in app, the account pages or `/api`. It names the sitemap. Any other build (staging, previews, local) shuts every crawler out. |
| `/sitemap.xml` | `src/app/sitemap.ts` | The 16 public pages of `INDEXED_PATHS`, with full addresses: home, tarifs, the three use-case pages, the guides and their list, the user guide, inscription and the five legal pages. |
| Canonical address | `publicPageMetadata` in `src/lib/seo/metadata.ts` | Each public page names its own address, so `?next=` or other query strings never make a second copy. |
| Link previews | same helper | Title, description and image for WhatsApp, LinkedIn, Facebook and X. |
| noindex | `src/app/[locale]/(app)/layout.tsx`, password pages, offline page | Signed-in pages and one-time pages stay out of results. |

Production is decided at build time: `APP_ENV=production`, or `VERCEL_ENV=production` when `APP_ENV` is not set. Staging is built as a Vercel preview, so it never counts.

The public pages and the private paths are listed once, in `src/lib/seo/site.ts`. A new public page needs three things:

1. Its path in `INDEXED_PATHS`, so it joins the sitemap.
2. `publicPageMetadata` in its `generateMetadata`.
3. Its path in the proxy's `PUBLIC_PATHS` (`src/proxy.ts`), or crawlers land on the sign-in page.

## The preview image

`public/og/kolabreport.png`, 1200 by 630. Drawn by `scripts/generate-og-image.mjs` from the logo and the landing page tagline. After changing either, run `node scripts/generate-og-image.mjs` and commit the new image.

To see what a shared link looks like, paste a page address into the LinkedIn Post Inspector or the Facebook Sharing Debugger. Both are free. They keep a copy for a while, so ask them to scrape again after a change.

## Structured data (KRB-259)

The home page, the pricing page and each guide carry a `<script type="application/ld+json">` that tells search engines, in schema.org terms:

| Node | Pages | Content |
| --- | --- | --- |
| `Organization` | home, tarifs, guides | Mocktar Technologies, its site, support e-mail, phone and address, and the KolabReport brand with its logo. From `src/content/legal/publisher.ts`. Its `sameAs` lists the company's live profiles, and the brand's lists KolabReport's (`PROFILES` in the same file). |
| `WebSite` | home | The site name KolabReport, which Google can show above the result. |
| `WebApplication` | home, tarifs | What KolabReport is, its live profiles as `sameAs`, and every offer sold online with its price in FCFA, from `src/lib/billing/catalog.ts`. Institution has no price, since it is sold on quote. |
| `FAQPage` | home, tarifs | The questions and answers the page shows, from `messages/fr.json`. |
| `Article` | guides | The H1 as headline, the meta description, the canonical address, the share image and the publication and update dates the page shows. Mocktar Technologies is the author and the publisher. From `src/content/resources/pages.ts`. |

The code is in `src/lib/seo/structured-data.ts`. The FAQ question lists live in `src/content/site-faq.ts`, read by the pages and the structured data alike, so a question added to a page reaches search engines with no other change. A new price in the catalogue does the same.

Closed FAQ answers stay in the page HTML, hidden, so search engines read them without opening the accordion.

What to expect from Google:

- FAQ rich results: since August 2023 Google shows them only for well-known government and health sites. The FAQ still helps Bing and AI answer engines.
- Software rich results (stars and price under the result): Google asks for a rating or reviews. We have none yet and must not invent any. When real customer reviews exist, they can be added.

To check the data after a production deploy, paste `https://kolabreport.com/fr`, `https://kolabreport.com/fr/tarifs` and one guide, such as `https://kolabreport.com/fr/ressources/plan-rapport-audit`, into the Rich Results Test (search.google.com/test/rich-results) and the Schema Markup Validator (validator.schema.org). Both are free.

## Target searches (KRB-261)

The searches we want the public pages to answer, in French. They are a first guess from what buyers in Benin, Togo and Côte d'Ivoire call their work: no free tool gave search volumes. Search Console (KRB-260) will show the real queries after a few weeks, and this list changes with it.

| Search | Page |
| --- | --- |
| logiciel rapport d'audit | home |
| rédaction rapport d'audit en équipe | home |
| rédaction rapport d'évaluation, rapport d'évaluation de projet | home |
| outil collaboratif rapport cabinet, rédaction collaborative de rapport | home |
| logiciel bureau d'études rapport, rapport d'étude | home |
| rédiger un rapport avec l'IA | home |
| prix logiciel rapport FCFA, abonnement Mobile Money | tarifs |
| plan rapport d'audit, plan type rapport d'audit, structure d'un rapport d'audit | guide `plan-rapport-audit` |
| rédiger un rapport d'évaluation de projet, critères CAD OCDE | guide `rapport-evaluation-projet` |
| consolider un rapport à plusieurs experts, harmoniser un rapport rédigé à plusieurs | guide `consolider-livrables-experts` |
| any of the above with Bénin, Cotonou, Togo, Lomé, Côte d'Ivoire or Abidjan | home, tarifs |

We avoid "rapport d'expertise" as a lead term: in French search it mostly means insurance, car and court experts, who are not our buyers.

What each page says:

| Page | Title | Description |
| --- | --- | --- |
| Home | KolabReport : rapports d'audit et d'évaluation en équipe | Cabinets et bureaux d'études, one section per expert, the AI first draft, Word and PDF, the free trial |
| Tarifs | Tarifs en FCFA, essai gratuit de 14 jours | The Indépendant, Cabinet and Pass Mission prices, free readers, Mobile Money |
| Guide | Guide d'utilisation, rôle par rôle | What the guide covers |

The home headline keeps its line ("Une section par expert. Un seul rapport à livrer."), with a short line above it in the same H1: "Rapports d'audit, d'évaluation et d'étude".

Prices and the trial length in this copy come from the catalogue (`src/lib/seo/copy.ts`). `src/lib/seo/copy.test.ts` fails when a title passes 60 characters or a description 155, the most Google shows in full.

## Use-case pages (KRB-262)

Three public pages, one per kind of report:

| Page | Path | Screenshot |
| --- | --- | --- |
| Rapports d'audit | `/fr/solutions/rapport-d-audit` | Report table of contents |
| Rapports d'évaluation | `/fr/solutions/rapport-d-evaluation` | AI draft |
| Rapports d'études | `/fr/solutions/rapport-d-etude` | Section deliverables |

Each one says who it is for, shows an example plan with who writes each section, what the AI does with the deliverables, a guide screenshot and the trial button. The landing page links to them between the features and the FAQ, and the footer has a "Cas d'usage" column.

All their text is in `src/content/use-cases/pages.ts`, so it reads as one document. Every claim there matches the guide: when a feature changes, update the guide, then these pages. `pages.test.ts` checks the title and description lengths, French spacing and that each page is in the sitemap. A new use case is one more entry in `USE_CASES`: the route, sitemap, footer and landing cards pick it up.

## Guides (KRB-277)

Three public articles that answer what buyers search for before they look for a tool, and a page that lists them:

| Page | Path | Title tag |
| --- | --- | --- |
| List | `/fr/ressources` | Guides pour rédiger vos rapports · KolabReport |
| Plan type d'un rapport d'audit | `/fr/ressources/plan-rapport-audit` | Plan type d'un rapport d'audit · KolabReport |
| Rédiger un rapport d'évaluation de projet | `/fr/ressources/rapport-evaluation-projet` | Rédiger un rapport d'évaluation de projet · KolabReport |
| Consolider les livrables de plusieurs experts | `/fr/ressources/consolider-livrables-experts` | Consolider les livrables de plusieurs experts · KolabReport |

The user guide (`/fr/guide`) explains the app. The guides explain the job: how to plan, write and assemble a report. The two stay apart: the list sends readers who want to learn the app to the user guide, and the footer has a "Ressources" link next to "Guide d'utilisation".

Each guide has an H1, 700 to 1,000 words of practical text, then a closing part, "Avec KolabReport", that says what the app does for that job and links to its use-case page and to `/fr/inscription`. The trial band of the use-case pages follows it (`TrialCta`, in `src/components/use-cases/trial-cta.tsx`).

All their text is in `src/content/resources/pages.ts`, with the publication and update dates. Rules for that text:

- Accuracy first. Name a framework only where it applies (the OECD DAC criteria for evaluations, the usual parts of an audit report). No invented statistics, laws, quotes or sources. A worked example says its figures are made up.
- The closing part describes only what KolabReport does today. Check the user guide and the use-case pages before changing it.
- When a guide changes, set its `updatedAt`. The page shows the new date and the structured data gives it as `dateModified`.

`pages.test.ts` checks the title and description lengths, the word count, the closing links, that every link leads to a public page, the French spacing and the dashes. A new guide is one more entry in `RESOURCES`: the route, the list, the sitemap and the structured data pick it up. After the deploy, request indexing for its address in Search Console (see below).

## Search Console and Bing (KRB-260)

Set up on 30 October 2026, with the v1.0.7 release.

| What | Where | Detail |
| --- | --- | --- |
| Google Search Console | search.google.com/search-console, owner: Mocktar's Google account | A **Domain** property for `kolabreport.com`, so it covers `www` and every page under `/fr`. |
| Verification | GoDaddy, **My Products > kolabreport.com > DNS** | A TXT record on `@` with the value `google-site-verification=...`. Never delete it: Google checks it again and drops the property when it is gone. |
| Sitemap | Search Console, **Sitemaps** | `https://kolabreport.com/sitemap.xml`. A Domain property needs the full address, not just `sitemap.xml`. |
| Bing Webmaster Tools | bing.com/webmasters | Imported from Search Console, which brings the verification. The import does not bring the sitemap of a Domain property: it was added by hand in **Sitemaps** with the full address. Bing read the 12 addresses on the first day. |

To give someone else access, use **Settings > Users and permissions** in Search Console. Give **Full** access, not Owner, unless they run the site.

What to look at, once a week the first month, then once a month:

- **Pages**: how many pages are indexed and why the others are not. Every sitemap page should end up indexed: 16 since KRB-277. A signed-in page in the list means a `noindex` or the proxy is wrong.
- **Performance**: the searches that show the site and the ones that bring clicks. Compare them with the target searches above and update the table and the titles when they differ.
- **Sitemaps**: the status stays **Success**. "Couldn't fetch" on the first day is common; a red status after that is worth a look.

After adding or changing a public page, paste its address into **URL inspection** and click **Request indexing**. Google allows about ten requests a day.

## Directory listings (KRB-263)

Free listings, so buyers who look for a firm in a directory find KolabReport, and search engines see the same company in several places. Most directories mark their links `nofollow`, so they do little for ranking on their own.

The owner creates each account. Every listing links to `https://kolabreport.com/fr` and copies the name, address, phone and texts below word for word. Search engines compare listings, and a listing that differs from the others makes all of them less trusted.

### What every listing gets

| Field | Value |
| --- | --- |
| Company | Mocktar Technologies |
| Product | KolabReport |
| Address | C 1357 Houeyiho, 07BP91 Cotonou, République du Bénin |
| Phone | +229 01 69 70 62 86, written this way everywhere. On a form with a separate country field: Bénin (+229), then 01 69 70 62 86. |
| E-mail | support@mocktar.com |
| Site | `https://kolabreport.com/fr` |
| Areas served | Bénin, Togo, Côte d'Ivoire |
| Logo | `public/icons/icon-512.png`, 512 by 512 |
| Cover image | `public/og/kolabreport.png`, 1200 by 630 |
| Photos | Screenshots from `public/guide/`, where a listing takes photos |

The name, address and phone come from `src/content/legal/publisher.ts`, like the legal notice and the structured data. When they change there, update every live listing the same week.

Short text, 120 characters at most. It goes in the LinkedIn tagline and in any slogan or one-line field:

> Rapports d'audit, d'évaluation et d'étude rédigés en équipe, avec l'IA pour le premier jet.

Long text, 750 characters at most, Google's limit and the lowest of the lot:

> KolabReport est un logiciel en ligne pour rédiger en équipe des rapports d'audit, d'évaluation et d'étude. Le chef de mission découpe le rapport en sections et attribue chacune à un expert. Chaque expert dépose ses pièces (Word, Excel, CSV ou PDF), part d'un brouillon préparé par l'IA, le relit et valide son texte. Le chef de mission suit l'avancement de chaque section et exporte le rapport final en Word ou en PDF. KolabReport s'adresse aux cabinets d'audit et de conseil et aux bureaux d'études du Bénin, du Togo et de Côte d'Ivoire. Abonnement en FCFA, paiement par Mobile Money ou carte bancaire. Édité par Mocktar Technologies, à Cotonou.

The long text has no web address, no price and no trial offer: Google refuses a description with any of them. The site has the prices and the trial.

### The listings

In this order. The first two take a few minutes each.

| Listing | Where | How | Status |
| --- | --- | --- | --- |
| LinkedIn pages | linkedin.com, from the owner's own profile | KolabReport is a venture of Mocktar Technologies, so the company has the company page ([linkedin.com/company/mocktar-technologies](https://www.linkedin.com/company/mocktar-technologies/)) and KolabReport a Showcase page under it ([linkedin.com/showcase/kolabreport](https://www.linkedin.com/showcase/kolabreport/)), made from the company page with **Admin tools > Create a Showcase page**. Each later venture gets its own Showcase page. On the KolabReport page: industry Software Development, tagline the short text, **About** the long text, the logo, a 1128 by 191 cover, a **Sign up** button to `/fr/inscription`, the phone and the Cotonou address. Both addresses are in `PROFILES` (`src/content/legal/publisher.ts`). | Live, 2026-11-02 |
| Go Africa Online, Bénin | goafricaonline.com/bj, the free company sign-up | Company Mocktar Technologies, brand KolabReport, the closest software or IT category, then the fields and the long text above and the logo. Decline the paid packs: the free listing is enough. | To do |
| Google Business Profile | business.google.com | Only if Mocktar Technologies meets clients in person, for example to set up or train a team at their office. Google refuses online-only businesses and can suspend a profile that breaks this rule. If it qualifies: service-area business, address hidden, service areas around Cotonou (Google wants them within about two hours' drive), category Software company, verification by video. | Owner decides |
| Bing Places | bing.com/forbusiness | A new listing for Mocktar Technologies, software category, address hidden, the three countries as service areas. If the Google profile exists, import it instead of typing. Verify with whichever method Bing offers (phone, e-mail or post). If Benin is not in its country list, skip it. | To do |
| CCI Bénin | The chamber of commerce, by e-mail or at its office | No public member directory was found online. Ask whether it publishes one that lists software firms, and join it if it is free. | To ask |
| Go Africa Online, Togo and Côte d'Ivoire | goafricaonline.com/tg and /ci | Skipped. Each country site lists firms at an address in that country. We have none there, and a made-up address breaks the rule above. Add them when there is an office there. | Skipped |
| CCI Togo, CCI Côte d'Ivoire | | Skipped: the company is not registered in either country. | Skipped |

When a listing goes live, set its status to **Live** with the date, and open its link once to check it lands on `/fr`. If it has a stable public address, add it to `PROFILES` in `src/content/legal/publisher.ts`: the company's listings under `publisher`, KolabReport's under `product`. When the phone, address or texts change, update every live listing.
