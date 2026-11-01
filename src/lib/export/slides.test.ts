import { describe, expect, it } from "vitest";
import { chunk, firstSentence, sectionNotes, sectionPoints, shorten, SLIDE_LIMITS } from "./slides";
import { SAMPLE_MARKDOWN } from "./test-document";

// The text of the slide deck (KRB-249): every point comes from the report.

describe("firstSentence", () => {
  it("keeps the first sentence of a paragraph", () => {
    expect(firstSentence("Le taux d'accès est de 62 %. Il était de 48 % en 2023.")).toBe(
      "Le taux d'accès est de 62 %.",
    );
  });

  it("does not stop at an abbreviation or a decimal number", () => {
    expect(firstSentence("M. Diallo a relevé 3.5 points. La suite vient ensuite.")).toBe(
      "M. Diallo a relevé 3.5 points.",
    );
  });

  it("keeps a text with one sentence whole", () => {
    expect(firstSentence("Visite du site le 12 mars")).toBe("Visite du site le 12 mars");
  });
});

describe("shorten", () => {
  it("leaves a short text as it is", () => {
    expect(shorten("Trois forages sur dix sont en panne.", 50)).toBe("Trois forages sur dix sont en panne.");
  });

  it("cuts a long text at a word and ends it with an ellipsis", () => {
    const point = shorten(
      "Les recettes de la mutuelle couvrent les dépenses courantes, mais pas les investissements",
      40,
    );
    expect(point).toBe("Les recettes de la mutuelle couvrent…");
    expect(point.length).toBeLessThanOrEqual(40);
  });
});

describe("sectionPoints", () => {
  it("takes the first sentence of paragraphs and list items, in reading order", () => {
    const markdown = [
      "Le programme a touché 1 240 ménages. Les détails suivent.",
      "",
      "## Constats",
      "",
      "- 62 % des puits sont fonctionnels",
      "- Le coût moyen est de 15 000 FCFA. Il varie selon les communes.",
      "",
      "| Commune | Puits |",
      "| --- | --- |",
      "| Kandi | 12 |",
    ].join("\n");
    expect(sectionPoints(markdown)).toEqual([
      "Le programme a touché 1 240 ménages.",
      "62 % des puits sont fonctionnels",
      "Le coût moyen est de 15 000 FCFA.",
    ]);
  });

  it("keeps at most five points", () => {
    const markdown = Array.from({ length: 8 }, (_, index) => `- Point ${index + 1}`).join("\n");
    expect(sectionPoints(markdown)).toEqual(["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"]);
  });

  it("shows no figure that is not in the section text", () => {
    const points = sectionPoints(SAMPLE_MARKDOWN);
    expect(points.length).toBeGreaterThan(0);
    for (const point of points) {
      for (const figure of point.match(/\d[\d\s,.]*/g) ?? []) {
        expect(SAMPLE_MARKDOWN).toContain(figure.trim());
      }
      expect(point.length).toBeLessThanOrEqual(SLIDE_LIMITS.pointChars);
    }
  });

  it("has no point for an empty section", () => {
    expect(sectionPoints(null)).toEqual([]);
    expect(sectionPoints("   \n")).toEqual([]);
  });
});

describe("sectionNotes", () => {
  it("keeps the whole text, lists and tables included, as plain lines", () => {
    const notes = sectionNotes("Intro.\n\n- Un\n- Deux\n\n| A | B |\n| --- | --- |\n| 1 | 2 |", "(suite)");
    expect(notes).toBe("Intro.\n- Un\n- Deux\nA | B\n1 | 2");
  });

  it("cuts a long text and says the rest is in the report", () => {
    const long = Array.from({ length: 4000 }, (_, index) => `Phrase numéro ${index}.`).join("\n\n");
    const notes = sectionNotes(long, "(suite)");
    expect(notes.length).toBeLessThanOrEqual(SLIDE_LIMITS.notesChars + "\n(suite)".length);
    expect(notes.endsWith("\n(suite)")).toBe(true);
  });
});

describe("chunk", () => {
  it("splits lines into slides, with one empty slide for no lines", () => {
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(chunk([], 2)).toEqual([[]]);
  });
});
