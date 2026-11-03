import type { UseCaseSlug } from "@/content/use-cases/pages";
import { TRIAL } from "@/lib/billing/catalog";
import type { Resource } from "./types";

// The guides (KRB-277): one public article per search buyers make, under
// /fr/ressources. All their text is here so it reads as one document. The
// closing paragraph of each guide describes only what KolabReport does today:
// check the user guide (src/content/guide) and the use-case pages
// (src/content/use-cases/pages.ts) before changing it. Shared labels are in
// messages/fr.json under Resources.

/** Where the guides live, without the locale prefix. The user guide is /guide, a separate page. */
export const RESOURCES_PATH = "/ressources";

/** The day the three guides went live. */
const FIRST_PUBLISHED_AT = "2026-11-03";

export const RESOURCES = [
  {
    slug: "plan-rapport-audit",
    metaTitle: "Plan type d'un rapport d'audit",
    metaDescription:
      "Les parties d'un rapport d'audit, du résumé aux annexes, et la façon de rédiger un constat : critère, constat, cause, conséquence et recommandation.",
    title: "Plan type d'un rapport d'audit",
    summary: "Les parties du rapport, du résumé aux annexes, et la rédaction d'un constat.",
    lead: "La direction lit d'abord le résumé. Les responsables des services lisent ensuite les constats qui les concernent. Un bon plan sert ces deux lectures. Voici les parties d'un rapport d'audit, ce que chacune contient et la façon de rédiger un constat.",
    publishedAt: FIRST_PUBLISHED_AT,
    updatedAt: FIRST_PUBLISHED_AT,
    solution: "rapport-d-audit",
    sections: [
      {
        id: "quel-audit",
        title: "Pour quel type d'audit",
        body: [
          "Ce plan vaut pour les audits organisationnels, de conformité, de gestion, de procédures ou de projet, menés par un cabinet ou par un service d'audit interne. Le rapport d'un commissaire aux comptes sur les états financiers suit un modèle fixé par les normes d'audit, comme la norme internationale ISA 700 : ce guide ne le couvre pas.",
          "Si les termes de référence de la mission imposent un plan, suivez-le, avec les mêmes titres et dans le même ordre. Le client compare le rapport à ses termes de référence : il doit retrouver chaque point attendu sans le chercher.",
        ],
      },
      {
        id: "plan-type",
        title: "Le plan type",
        body: [
          "Sans plan imposé, un rapport d'audit compte en général ces parties, dans cet ordre :",
          {
            table: {
              caption: "Plan type d'un rapport d'audit",
              head: ["Partie", "Ce qu'elle contient"],
              rows: [
                [
                  "Page de garde",
                  "Le titre de la mission, l'entité auditée, la période couverte, le commanditaire, le cabinet, la date et la version du rapport (provisoire ou définitif).",
                ],
                ["Sommaire et sigles", "Le sommaire numéroté, puis la liste des sigles et abréviations."],
                [
                  "Résumé",
                  "L'objectif de la mission, la conclusion générale, les principaux constats et les recommandations prioritaires.",
                ],
                [
                  "Introduction",
                  "Le contexte, les objectifs, le périmètre (entités, processus, période) et le référentiel de l'audit.",
                ],
                [
                  "Méthodologie",
                  "Les travaux réalisés et leurs dates, les fonctions rencontrées, les échantillons testés et les limites rencontrées.",
                ],
                [
                  "Constats et recommandations",
                  "Une partie par domaine ou par processus audité. Chaque constat est suivi de sa recommandation.",
                ],
                ["Conclusion", "L'appréciation d'ensemble au regard des objectifs de la mission."],
                [
                  "Plan d'action",
                  "Le tableau des recommandations, avec leur priorité, le responsable, l'échéance et la réponse de l'audité.",
                ],
                [
                  "Annexes",
                  "Les termes de référence, la liste des personnes rencontrées, les documents consultés et le détail des tests.",
                ],
              ],
            },
          },
        ],
      },
      {
        id: "resume",
        title: "Le résumé, écrit en dernier",
        body: [
          "Le résumé est la partie la plus lue. Écrivez-le quand les constats sont validés, sinon il faudra le reprendre. Tenez-le sur une à deux pages : l'objectif de la mission en une phrase, la conclusion générale, puis les constats majeurs et les recommandations prioritaires. Un lecteur qui ne lit que le résumé doit savoir ce qui fonctionne, ce qui ne fonctionne pas et ce qu'il faut faire en premier.",
          "N'y mettez rien qui ne soit pas dans le corps du rapport. Chaque constat cité dans le résumé renvoie au numéro de la partie qui le développe.",
        ],
      },
      {
        id: "introduction-et-methodologie",
        title: "Introduction et méthodologie",
        body: [
          "L'introduction fixe le cadre. Le périmètre dit ce qui a été audité, et aussi ce qui ne l'a pas été : une filiale, un exercice ou un processus exclu. Le référentiel liste les règles auxquelles vous comparez la situation observée : manuel de procédures, textes réglementaires, clauses d'une convention de financement, normes professionnelles.",
          "La méthodologie montre que les conclusions reposent sur des travaux réels. Indiquez :",
          {
            list: [
              "les dates des travaux de terrain et les sites visités ;",
              "les entretiens, par fonction plutôt que par nom ;",
              "les documents examinés ;",
              "les tests : la population testée, la taille de l'échantillon et la façon de le choisir ;",
              "les limites : documents non transmis, personnes absentes, sites non visités, et ce qu'elles changent aux conclusions.",
            ],
          },
        ],
      },
      {
        id: "rediger-un-constat",
        title: "Rédiger un constat",
        body: [
          "Le corps du rapport se lit constat par constat. Beaucoup d'auditeurs décomposent chaque constat en cinq éléments :",
          {
            list: [
              "**Critère** : la règle attendue, avec sa source (article du manuel de procédures, clause du contrat, texte de loi).",
              "**Constat** : ce que vous avez observé, chiffré, avec la pièce qui le prouve.",
              "**Cause** : pourquoi l'écart existe, d'après les entretiens et les documents.",
              "**Conséquence** : le risque ou l'effet réel, avec un montant quand c'est possible.",
              "**Recommandation** : l'action qui traite la cause, pas seulement le symptôme.",
            ],
          },
          "Un exemple, avec des chiffres inventés : le manuel de procédures exige deux signatures pour tout paiement de plus de 500 000 FCFA (article 4.2). Sur 40 paiements de ce montant tirés au hasard entre janvier et juin, 9 ne portent qu'une signature. Le second signataire est souvent en mission et n'a pas de suppléant. Ces 9 paiements, 12,6 millions de FCFA au total, sont sortis sans le contrôle prévu. Recommandation : désigner un suppléant pour chaque signataire et faire vérifier chaque mois la liste des paiements à une seule signature.",
          "Parlez des fonctions et des processus, pas des personnes. Évitez les adjectifs comme grave ou inacceptable : le montant et le risque suffisent. Classez ensuite chaque constat par priorité, par exemple haute, moyenne ou basse, selon une règle que la méthodologie explique. Le lecteur sait alors par où commencer.",
        ],
      },
      {
        id: "recommandations-et-plan-d-action",
        title: "Recommandations et plan d'action",
        body: [
          "Une bonne recommandation dit qui fait quoi, et pour quand. Elle découle d'un constat, et chaque constat important en a au moins une. Évitez les formules vagues comme renforcer le contrôle interne : nommez le contrôle à mettre en place.",
          "Le plan d'action reprend toutes les recommandations dans un tableau : numéro, recommandation, priorité, responsable, échéance et réponse de l'audité. Ce tableau sert ensuite au suivi : à la mission suivante, l'auditeur repart de là.",
          "La réponse de l'audité se recueille en général après la restitution du rapport provisoire. Le rapport définitif l'intègre, avec les corrections retenues. Si l'audité apporte une pièce nouvelle, corrigez le constat. S'il le conteste sans pièce, gardez le constat et citez sa réponse : le lecteur juge sur pièces.",
        ],
      },
      {
        id: "annexes-et-relecture",
        title: "Annexes et relecture",
        body: [
          "Les annexes portent ce qui alourdirait le corps du rapport : les termes de référence, la liste des personnes rencontrées, les documents consultés, le détail des échantillons et les tableaux complets. Le corps du rapport renvoie à chaque annexe par son numéro.",
          "Avant l'envoi, faites relire le rapport par une personne qui n'a pas participé à la mission. Elle vérifie que chaque chiffre du résumé se retrouve dans les constats, que la numérotation se suit et que chaque recommandation repose sur un constat.",
        ],
      },
    ],
    closing: [
      `Avec KolabReport, importez le plan depuis les termes de référence, en Word, en PDF ou en texte : chaque titre devient une section, que vous attribuez ensuite à un auditeur. Chaque auditeur dépose ses pièces dans sa section, part d'un brouillon de l'IA qui cite les fichiers utilisés, et le relit avant de l'accepter. Le modèle Recommandations classe les recommandations par priorité. Le chef de mission suit l'avancement de chaque section et exporte le rapport en Word ou en PDF, avec la liste des fichiers déposés en annexe. Voyez [comment une équipe rédige un rapport d'audit dans KolabReport](/solutions/rapport-d-audit), ou [créez un compte](/inscription) pour un essai gratuit de ${TRIAL.days} jours, sans carte bancaire.`,
    ],
  },
  {
    slug: "rapport-evaluation-projet",
    metaTitle: "Rédiger un rapport d'évaluation de projet",
    metaDescription:
      "Plan du rapport, critères du CAD de l'OCDE, matrice d'évaluation, constats, conclusions et recommandations : la méthode, étape par étape.",
    title: "Rédiger un rapport d'évaluation de projet",
    summary: "Des termes de référence aux recommandations, avec les critères du CAD de l'OCDE.",
    lead: "Une évaluation à mi-parcours ou finale se termine par un rapport que le commanditaire, souvent un bailleur, un ministère ou une ONG, lit critère par critère. Ce guide suit l'ordre du travail : partir des termes de référence, organiser l'analyse avec les critères du CAD de l'OCDE, puis rédiger les constats, les conclusions et les recommandations.",
    publishedAt: FIRST_PUBLISHED_AT,
    updatedAt: FIRST_PUBLISHED_AT,
    solution: "rapport-d-evaluation",
    sections: [
      {
        id: "termes-de-reference",
        title: "Partir des termes de référence",
        body: [
          "Les termes de référence fixent l'objet de l'évaluation, les questions évaluatives, les critères à couvrir, le calendrier et souvent le plan du rapport. Lisez-les avec toute l'équipe avant la collecte, et notez chaque livrable attendu avec sa date.",
          "Beaucoup de missions commencent par un rapport de démarrage. Il précise la méthode et contient la matrice d'évaluation : pour chaque question, le critère concerné, les indicateurs ou éléments de jugement, les sources et les outils de collecte. Cette matrice sert ensuite de squelette au rapport final : chaque question y trouve sa réponse, avec les preuves annoncées.",
        ],
      },
      {
        id: "criteres-cad-ocde",
        title: "Les six critères du CAD de l'OCDE",
        body: [
          "Le Comité d'aide au développement (CAD) de l'OCDE propose six critères d'évaluation, dont les définitions ont été révisées en 2019. La cohérence a été ajoutée lors de cette révision. Beaucoup de bailleurs reprennent ces critères dans leurs termes de référence.",
          {
            table: {
              caption: "Les critères d'évaluation du CAD de l'OCDE",
              head: ["Critère", "La question de fond"],
              rows: [
                [
                  "Pertinence",
                  "L'intervention répond-elle aux besoins des bénéficiaires et aux priorités du pays et des partenaires, y compris quand le contexte change ?",
                ],
                [
                  "Cohérence",
                  "S'accorde-t-elle avec les autres interventions menées dans le pays, le secteur ou l'institution ?",
                ],
                [
                  "Efficacité",
                  "Atteint-elle ses objectifs et ses résultats, y compris pour les différents groupes de bénéficiaires ?",
                ],
                ["Efficience", "Les résultats sont-ils obtenus de façon économique et dans les délais ?"],
                [
                  "Impact",
                  "Quels effets de plus haut niveau, positifs ou négatifs, voulus ou non, l'intervention produit-elle ?",
                ],
                [
                  "Durabilité (ou viabilité)",
                  "Les bénéfices nets de l'intervention durent-ils, ou vont-ils durer ?",
                ],
              ],
            },
          },
          "L'OCDE demande d'appliquer ces critères avec discernement, pas de façon mécanique. En pratique, les termes de référence disent lesquels traiter et avec quel poids. Une évaluation à mi-parcours, par exemple, a rarement assez de recul pour mesurer l'impact.",
          "Beaucoup de termes de référence ajoutent des questions transversales, comme le genre, l'inclusion ou l'environnement. Traitez-les dans chaque critère ou dans une partie à part, selon ce que demande le commanditaire.",
        ],
      },
      {
        id: "plan-du-rapport",
        title: "Le plan du rapport",
        body: [
          "Quand les termes de référence n'imposent pas de plan, celui-ci couvre ce que les commanditaires attendent en général :",
          {
            list: [
              "**Résumé exécutif** : l'objet de l'évaluation, la méthode en deux phrases, les principales conclusions et les recommandations. Les termes de référence en limitent souvent la longueur.",
              "**Introduction** : l'objet et la portée de l'évaluation, et ses utilisateurs.",
              "**Description du projet** : objectifs, logique d'intervention ou cadre logique, zones, budget, partenaires et calendrier.",
              "**Méthodologie** : questions évaluatives, matrice, échantillonnage, outils de collecte, déroulement, limites et mesures prises pour les compenser.",
              "**Constats**, organisés par critère ou par question évaluative.",
              "**Conclusions** : le jugement porté sur chaque critère.",
              "**Leçons apprises** : ce qui vaut au-delà de ce projet.",
              "**Recommandations**, adressées chacune à un acteur précis et classées par priorité.",
              "**Annexes** : termes de référence, matrice d'évaluation, outils de collecte, liste des personnes rencontrées, documents consultés.",
            ],
          },
        ],
      },
      {
        id: "constats",
        title: "Des constats appuyés sur des preuves",
        body: [
          "Un constat dit ce que montrent les données, sans encore juger. Pour chaque indicateur du cadre logique, donnez la valeur de référence, la cible et la valeur atteinte, avec la source : rapport de suivi, base d'enquête ou registre.",
          "Croisez les sources. Un résultat confirmé par l'enquête, les entretiens et les documents du projet pèse plus qu'une déclaration isolée. C'est la triangulation. Quand les sources divergent, dites-le et expliquez comment vous avez tranché.",
          "Citez les personnes interrogées sans les nommer : rattachez chaque citation à une catégorie, par exemple une productrice membre d'un groupement. Gardez les résultats négatifs et les effets non prévus. Un rapport qui ne montre que des réussites ne convainc pas le commanditaire.",
        ],
      },
      {
        id: "conclusions-et-recommandations",
        title: "Des conclusions aux recommandations",
        body: [
          "Les conclusions répondent aux questions évaluatives. Chacune s'appuie sur plusieurs constats et porte un jugement : le projet est-il pertinent, efficace, efficient ? Si les termes de référence demandent une note par critère, donnez l'échelle utilisée et justifiez chaque note.",
          "Chaque recommandation découle d'une conclusion. Elle dit qui doit agir (le ministère, l'unité de gestion du projet, le bailleur), ce qu'il faut faire et dans quel délai. Une liste courte de recommandations réalistes sera mieux suivie qu'une longue liste.",
          "Vérifiez la chaîne avant l'envoi : chaque recommandation renvoie à une conclusion, et chaque conclusion à des constats du rapport.",
        ],
      },
      {
        id: "rediger-a-plusieurs",
        title: "Rédiger à plusieurs",
        body: [
          "Une équipe d'évaluation compte souvent un chef d'équipe et des experts thématiques. Répartissez les critères ou les questions entre eux dès le rapport de démarrage, avec une date de remise pour chaque partie. Le chef d'équipe rédige le résumé, les conclusions et les recommandations, qui demandent une vue d'ensemble.",
          "Le rapport provisoire est souvent présenté lors d'un atelier de restitution, puis commenté par écrit. Beaucoup de commanditaires demandent un tableau qui montre comment chaque commentaire a été traité : accepté, refusé avec une raison, ou déjà couvert. Préparez-le en même temps que le rapport final.",
        ],
      },
    ],
    closing: [
      `KolabReport suit ce découpage. Importez les termes de référence : chaque titre devient une section, et le texte sous le titre devient ses consignes pour l'IA. Attribuez chaque critère à un évaluateur. Il dépose ses bases d'enquête en Excel ou en CSV et ses comptes rendus d'entretiens, et le modèle Analyse de données décrit ce que montrent les tableaux, sans faire vos calculs statistiques. Invitez le commanditaire comme lecteur : il lit le rapport sans le modifier, et les lecteurs sont gratuits. Voyez [un rapport d'évaluation type dans KolabReport](/solutions/rapport-d-evaluation), ou [créez un compte](/inscription) pour un essai gratuit de ${TRIAL.days} jours, sans carte bancaire.`,
    ],
  },
  {
    slug: "consolider-livrables-experts",
    metaTitle: "Consolider les livrables de plusieurs experts",
    metaDescription:
      "Plan commun, hypothèses partagées, une seule version, relecture de cohérence : la méthode pour faire un seul rapport des parties de plusieurs experts.",
    title: "Consolider les livrables de plusieurs experts en un seul rapport",
    summary: "Un cadre commun, une seule version et une relecture de cohérence avant la remise.",
    lead: "Une étude de faisabilité, un diagnostic ou une étude d'impact réunit souvent un ingénieur, un économiste, un environnementaliste et un sociologue. Chacun rend sa partie, et le chef de projet doit en faire un seul rapport, cohérent et lisible, avant la date de remise. Ce travail de consolidation commence bien avant l'arrivée des contributions.",
    publishedAt: FIRST_PUBLISHED_AT,
    updatedAt: FIRST_PUBLISHED_AT,
    solution: "rapport-d-etude",
    sections: [
      {
        id: "fixer-le-cadre",
        title: "Avant la rédaction, fixer le cadre",
        body: [
          "Un rapport difficile à consolider vient souvent d'un cadre flou au départ. Avant que les experts écrivent, fixez :",
          {
            list: [
              "**le plan détaillé**, numéroté jusqu'au deuxième niveau, avec l'auteur de chaque partie ;",
              "**une consigne par partie** : ce qu'elle doit contenir, une longueur indicative et les sources attendues ;",
              "**un gabarit commun** : styles de titres, format des tableaux et des figures, unités, façon de citer les sources ;",
              "**une liste de sigles** partagée, que chacun complète au lieu de tenir la sienne ;",
              "**les dates** : une date de remise par partie, assez tôt pour garder plusieurs jours de consolidation et de relecture avant la remise au client.",
            ],
          },
        ],
      },
      {
        id: "hypotheses-communes",
        title: "Une seule source pour les chiffres partagés",
        body: [
          "Les incohérences les plus visibles viennent des chiffres qui passent d'une partie à l'autre : population de la zone, année de référence, taux de change, prix unitaires, durée de vie des ouvrages. Si l'ingénieur dimensionne pour une population et que l'économiste calcule la rentabilité sur une autre, le lecteur le verra.",
          "Tenez une fiche d'hypothèses communes, avec la valeur, l'unité, la source et la date de chaque donnée partagée. Chaque expert la consulte avant d'écrire, et seul le chef de projet la modifie. Quand une valeur change, prévenez les auteurs des parties qui l'utilisent.",
        ],
      },
      {
        id: "une-seule-version",
        title: "Une seule version du rapport",
        body: [
          "Les contributions envoyées par e-mail ou par messagerie, en plusieurs versions, multiplient les erreurs : une correction faite dans une copie n'arrive pas dans l'autre.",
          "Décidez où se trouve la version de référence et qui a le droit de la modifier. Si vous travaillez avec des fichiers, nommez-les toujours de la même façon (numéro de partie, auteur, date) et rangez les anciennes versions dans un dossier à part. Demandez à chaque expert de joindre à sa partie les données et les documents qu'il a utilisés : vous en aurez besoin pour vérifier un chiffre.",
          "Suivez l'avancement partie par partie : non commencée, en cours, terminée. Un point d'étape court chaque semaine suffit souvent pour repérer la partie qui prend du retard.",
          "Si une partie n'arrive pas à la date prévue, ne bloquez pas le reste : consolidez les autres parties et laissez à sa place un renvoi à compléter. Décidez qui reprend la partie si son auteur ne peut pas la finir, et prévenez le client tôt si la date de remise est en jeu.",
        ],
      },
      {
        id: "relecture-de-coherence",
        title: "La relecture de cohérence",
        body: [
          "Quand les parties arrivent, lisez-les d'abord pour la cohérence, avant le style. Vérifiez :",
          {
            list: [
              "que le même chiffre a la même valeur partout, avec la même unité ;",
              "qu'aucune partie n'en contredit une autre, et que les doublons sont supprimés ou remplacés par un renvoi ;",
              "que les renvois entre parties pointent vers la bonne section ;",
              "que les termes techniques et les sigles restent les mêmes d'une partie à l'autre ;",
              "que chaque tableau et chaque figure a un numéro, un titre et une source.",
            ],
          },
          "Harmonisez ensuite le style : le même registre, le même temps, des phrases courtes. Gardez la voix de chaque expert dans son domaine, mais corrigez ce qui gêne la lecture d'ensemble. Quand une correction change le sens d'un passage, faites-la valider par son auteur.",
        ],
      },
      {
        id: "parties-transversales",
        title: "Les parties qui relient le tout",
        body: [
          "Le résumé, l'introduction, les conclusions et les recommandations reviennent au chef de projet. Rédigez-les quand les parties des experts sont stables, pas avant. Elles relient les parties entre elles et donnent la position de l'équipe.",
          "Les recommandations demandent le plus de travail. Chaque expert en propose dans son domaine : regroupez celles qui se recoupent, tranchez celles qui se contredisent, puis classez-les par priorité. Une solution technique qui coûte plus que ce que l'analyse financière juge supportable doit être revue avec les deux auteurs.",
        ],
      },
      {
        id: "relecture-finale",
        title: "La relecture finale",
        body: [
          "Faites lire le rapport complet, du début à la fin, par une personne qui n'en a écrit aucune partie. Elle le lit comme le client et repère ce que les auteurs ne voient plus.",
          "Avant l'envoi, contrôlez le sommaire et la numérotation, les numéros de page, les renvois aux annexes, la liste des personnes rencontrées et la bibliographie. Ouvrez le fichier final, Word ou PDF, et parcourez-le page par page : c'est là que se voient un tableau coupé ou une figure déplacée.",
          "Gardez enfin une trace de ce qui a servi : les livrables de chaque expert, rangés par partie. Si le client pose une question six mois plus tard, vous retrouvez la source.",
        ],
      },
    ],
    closing: [
      `Dans KolabReport, chaque expert rédige sa partie dans le même rapport, pas dans un fichier à part : il n'y a pas de versions à fusionner. Il dépose ses livrables dans sa section, part d'un brouillon de l'IA qui cite les fichiers utilisés, et ne modifie que ses propres sections. Le tableau de bord montre l'avancement de chaque section et de chaque expert. Le rapport s'exporte en Word ou en PDF, avec en annexe la liste des fichiers déposés dans chaque section, la personne qui les a ajoutés et leur date. Voyez [comment un bureau d'études organise un rapport d'étude](/solutions/rapport-d-etude), ou [créez un compte](/inscription) pour un essai gratuit de ${TRIAL.days} jours, sans carte bancaire.`,
    ],
  },
] as const satisfies readonly Resource[];

export type ResourceSlug = (typeof RESOURCES)[number]["slug"];

/** Path of a guide, without the locale prefix. */
export function resourcePath(slug: ResourceSlug): string {
  return `${RESOURCES_PATH}/${slug}`;
}

export type ResourceEntry = (typeof RESOURCES)[number];

export function findResource(slug: string): ResourceEntry | undefined {
  return RESOURCES.find((resource) => resource.slug === slug);
}

/**
 * The guide that closes on a use-case page, so that page can link back to it
 * (KRB-281). Read from the guides' `solution` field, so the two links can't
 * point at different pages.
 */
export function guideForSolution(slug: UseCaseSlug): ResourceEntry | undefined {
  return RESOURCES.find((resource) => resource.solution === slug);
}
