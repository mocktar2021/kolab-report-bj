// @vitest-environment node
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { buildReportPptx } from "./pptx";
import { SAMPLE_DOCUMENT } from "./test-document";
import type { ExportDocument } from "./types";

// The slide deck of a report (KRB-249), read back from the .pptx file.

async function xmlParts(doc: ExportDocument) {
  const zip = await JSZip.loadAsync(await buildReportPptx(doc));
  const names = Object.keys(zip.files).filter((name) => /\.(xml|rels)$/.test(name));
  return Promise.all(names.map(async (name) => ({ name, xml: await zip.file(name)!.async("string") })));
}

async function slides(doc: ExportDocument) {
  const zip = await JSZip.loadAsync(await buildReportPptx(doc));
  const read = async (pattern: RegExp) => {
    const names = Object.keys(zip.files)
      .filter((name) => pattern.test(name))
      .sort((a, b) => Number(a.match(/(\d+)\.xml$/)?.[1]) - Number(b.match(/(\d+)\.xml$/)?.[1]));
    return Promise.all(names.map((name) => zip.file(name)!.async("string")));
  };
  return {
    slides: await read(/^ppt\/slides\/slide\d+\.xml$/),
    notes: await read(/^ppt\/notesSlides\/notesSlide\d+\.xml$/),
    core: await zip.file("docProps/core.xml")!.async("string"),
  };
}

describe("buildReportPptx", () => {
  it("has a cover, a contents slide and one slide per section", async () => {
    const deck = await slides(SAMPLE_DOCUMENT);
    // Cover, Sommaire, then the three sections.
    expect(deck.slides).toHaveLength(5);
    expect(deck.slides[0]).toContain("Les Palmiers");
    expect(deck.slides[0]).toContain("Cabinet Dossou &amp; Associés");
    expect(deck.slides[0]).toContain("14 octobre 2026");
    expect(deck.slides[1]).toContain("Sommaire");
    expect(deck.slides[1]).toContain("1. Contexte et périmètre");
    expect(deck.slides[2]).toContain("1. Contexte et périmètre");
    expect(deck.slides[2]).toContain("Le maître d&apos;œuvre a mesuré la façade sud");
    expect(deck.core).toContain("Les Palmiers");
  });

  it("marks an empty section and keeps the whole text in the notes", async () => {
    const deck = await slides(SAMPLE_DOCUMENT);
    expect(deck.slides[3]).toContain("Section non rédigée.");
    const notes = deck.notes.join("");
    expect(notes).toContain("SELECT zone, AVG(t) FROM mesures");
    expect(notes).toContain("Façade nord | 24,5 °C | 60 %");
  });

  it("numbers subsections and splits a long contents over several slides", async () => {
    const doc: ExportDocument = {
      ...SAMPLE_DOCUMENT,
      sections: Array.from({ length: 12 }, (_, index) => ({
        title: `Partie ${index + 1}`,
        level: index % 3 === 2 ? (2 as const) : (1 as const),
        status: "completed" as const,
        assigneeName: null,
        markdown: `Texte ${index + 1}.`,
      })),
    };
    const deck = await slides(doc);
    // Cover, two contents slides, twelve sections.
    expect(deck.slides).toHaveLength(15);
    expect(deck.slides[2]).toContain("Sommaire (suite)");
    expect(deck.slides[5]).toContain("2.1 Partie 3");
  });

  it("escapes the names in every part, so PowerPoint and LibreOffice open the file", async () => {
    const parts = await xmlParts({
      ...SAMPLE_DOCUMENT,
      title: `Rapport <final> & "annexes" d'Atacora`,
      workspaceName: "Cabinet Dossou & Associés <Cotonou>",
    });
    for (const { name, xml } of parts) {
      // Every & starts an entity, and no tag holds the names' < or >.
      expect(xml.match(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);)/), name).toBeNull();
      expect(xml, name).not.toContain("<final>");
      expect(xml, name).not.toContain("<Cotonou>");
    }
    const core = parts.find(({ name }) => name === "docProps/core.xml")!.xml;
    expect(core).toContain("Cabinet Dossou &amp; Associés");
  });

  it("says when the report has no section", async () => {
    const deck = await slides({ ...SAMPLE_DOCUMENT, sections: [] });
    expect(deck.slides).toHaveLength(2);
    expect(deck.slides[1]).toContain("Ce rapport ne contient aucune section.");
  });
});
