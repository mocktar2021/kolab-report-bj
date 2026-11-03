// Version history of a section's text (KRB-247). The database writes the
// versions (report_section_versions); this file shapes them for the page.

/** How a version was written. Same values as the check on report_section_versions.source. */
export const SECTION_VERSION_SOURCES = ["save", "ai_accept", "restore"] as const;

export type SectionVersionSource = (typeof SECTION_VERSION_SOURCES)[number];

/**
 * The page lists this many versions, newest first. A section keeps its last
 * 50 versions and every version of the last 90 days, so a section saved
 * often can have more.
 */
export const SECTION_HISTORY_LIMIT = 100;

/** A row of report_section_versions as the page reads it, without the text. */
export type StoredSectionVersion = {
  id: string;
  saved_by: string | null;
  saved_at: string;
  source: string;
};

/** One version in the "Historique" panel. */
export type SectionVersionItem = {
  id: string;
  /** saved_at as Supabase returned it. */
  savedAt: string;
  source: SectionVersionSource;
  /** The author's name, or what to show when it is not known. */
  author: string;
  /** This version holds the section's text as the page loaded it. */
  current: boolean;
};

export function sectionVersionSource(value: string): SectionVersionSource {
  return SECTION_VERSION_SOURCES.find((source) => source === value) ?? "save";
}

/**
 * The rows for the panel. `currentVersion` is the section's
 * content_updated_at: the version saved at that exact time holds the
 * current text, since the database dates each version with it.
 */
export function sectionVersionItems(
  rows: StoredSectionVersion[],
  currentVersion: string,
  authorOf: (savedBy: string | null) => string,
): SectionVersionItem[] {
  return rows.map((row) => ({
    id: row.id,
    savedAt: row.saved_at,
    source: sectionVersionSource(row.source),
    author: authorOf(row.saved_by),
    current: row.saved_at === currentVersion,
  }));
}
