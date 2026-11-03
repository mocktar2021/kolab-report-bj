"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { log } from "@/lib/log";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/workspaces/schemas";

// The "Historique" panel of a section (KRB-247). A version is read with the
// user's rights: RLS shows the history of the sections they can read.
// restore_section_version saves the text of a version through the save
// path, so it checks the same rights and the same text version as a save.

export type SectionVersionTextResult =
  { ok: true; content: string | null } | { ok: false; error: "notFound" | "invalidInput" | "generic" };

export type RestoreSectionVersionResult =
  | { ok: true; version: string }
  | {
      ok: false;
      error: "conflict" | "forbidden" | "notFound" | "reportFinal" | "readOnly" | "invalidInput" | "generic";
    };

const versionSchema = z.object({ sectionId: uuidSchema, versionId: uuidSchema });

const restoreSchema = z.object({
  versionId: uuidSchema,
  // The content_updated_at string as loaded, kept as is: a JS Date would lose
  // the microseconds and never match.
  expectedVersion: z.string().min(1).max(64),
});

/** The text of one version, to compare it with the current text. */
export async function loadSectionVersion(input: {
  sectionId: string;
  versionId: string;
}): Promise<SectionVersionTextResult> {
  const parsed = versionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalidInput" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("report_section_versions")
    .select("content")
    .eq("id", parsed.data.versionId.toLowerCase())
    .eq("section_id", parsed.data.sectionId.toLowerCase())
    .maybeSingle();
  if (error) {
    log.error("sections: could not read a version", { error: error.message });
    return { ok: false, error: "generic" };
  }
  // RLS hides the versions of sections the user can't read.
  if (!data) return { ok: false, error: "notFound" };
  return { ok: true, content: data.content };
}

/** "Restaurer cette version": the version's text becomes the section's text, as a new version. */
export async function restoreSectionVersion(input: {
  versionId: string;
  expectedVersion: string;
}): Promise<RestoreSectionVersionResult> {
  const parsed = restoreSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalidInput" };

  const supabase = await createClient();
  const { data: version, error } = await supabase.rpc("restore_section_version", {
    p_version_id: parsed.data.versionId.toLowerCase(),
    p_expected_version: parsed.data.expectedVersion,
  });
  if (error) {
    switch (error.code) {
      case "40001":
        return { ok: false, error: "conflict" };
      case "42501":
        return { ok: false, error: "forbidden" };
      case "P0002":
        return { ok: false, error: "notFound" };
      // The report became final (KRB-20).
      case "KR020":
        return { ok: false, error: "reportFinal" };
      // The workspace became read-only (KRB-178).
      case "KR043":
        return { ok: false, error: "readOnly" };
      case "22007":
      case "22008":
        return { ok: false, error: "invalidInput" };
      default:
        log.error("sections: could not restore a version", { error: error.message });
        return { ok: false, error: "generic" };
    }
  }
  // The text shows on the report and the dashboard too, like after a save.
  revalidatePath("/", "layout");
  return { ok: true, version };
}
