// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sectionVersionItems, sectionVersionSource } from "./section-versions";

const NOW = "2026-11-03T10:30:00.654321+00:00";
const BEFORE = "2026-11-02T09:00:00.123456+00:00";

describe("sectionVersionItems", () => {
  it("marks the version saved at the section's text version as the current text", () => {
    const items = sectionVersionItems(
      [
        { id: "v2", saved_by: "u1", saved_at: NOW, source: "restore" },
        { id: "v1", saved_by: null, saved_at: BEFORE, source: "save" },
      ],
      NOW,
      (savedBy) => (savedBy === "u1" ? "Awa Dossou" : "Auteur inconnu"),
    );
    expect(items).toEqual([
      { id: "v2", savedAt: NOW, source: "restore", author: "Awa Dossou", current: true },
      { id: "v1", savedAt: BEFORE, source: "save", author: "Auteur inconnu", current: false },
    ]);
  });

  it("marks none when the text changed since its newest version", () => {
    const items = sectionVersionItems(
      [{ id: "v1", saved_by: "u1", saved_at: BEFORE, source: "save" }],
      NOW,
      () => "Awa Dossou",
    );
    expect(items[0]?.current).toBe(false);
  });
});

describe("sectionVersionSource", () => {
  it("keeps the known sources and reads anything else as a save", () => {
    expect(sectionVersionSource("ai_accept")).toBe("ai_accept");
    expect(sectionVersionSource("restore")).toBe("restore");
    expect(sectionVersionSource("import")).toBe("save");
  });
});
