// @vitest-environment node
import { after } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { workspaceIsWritable } from "@/lib/billing/state";
import { claimParse, runParse, type ParseClaim } from "@/lib/deliverables/parse-job";
import type { ParseMeta } from "@/lib/deliverables/parse/types";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceRole } from "@/lib/workspaces/server";
import { retryParse } from "./actions";

// Who may read a file again with "Relancer l'analyse", and which files
// (KRB-14, KRB-214, KRB-282). The claim itself is tested in parse-job.test.ts.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/billing/state", () => ({ workspaceIsWritable: vi.fn() }));
vi.mock("@/lib/deliverables/parse-job", () => ({ claimParse: vi.fn(), runParse: vi.fn() }));
vi.mock("@/lib/deliverables/server", () => ({ removeObjects: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/workspaces/server", () => ({ requireWorkspaceRole: vi.fn() }));

const FILE_ID = "5d0c3f7a-2b1e-4c6d-9a8b-7e6f5d4c3b2a";
const WORKSPACE_ID = "1c7cab58-1d5f-4b6a-8b54-7f1b3e2d4f22";
const EXPERT = "8f2a1b3c-4d5e-4f60-8a71-b2c3d4e5f607";
const SEEN = "2026-10-20T09:15:00.123456+00:00";

const WHOLE: ParseMeta = {
  version: 1,
  kind: "document",
  words: 30_000,
  characters: 180_000,
  tokenEstimate: 45_000,
  truncated: false,
};
/** What the 200,000 character cut before KRB-253 left on a longer file. */
const CUT: ParseMeta = { ...WHOLE, characters: 350_000, tokenEstimate: 87_500, truncated: true };

const CLAIM: ParseClaim = {
  id: FILE_ID,
  workspace_id: WORKSPACE_ID,
  storage_path: `${WORKSPACE_ID}/s1/rapport.docx`,
  file_name: "rapport.docx",
  updated_at: "2026-11-03T10:00:00.000000+00:00",
};

type Row = {
  id: string;
  workspace_id: string;
  storage_path: string;
  file_name: string;
  parse_status: string;
  parse_meta: ParseMeta | null;
  updated_at: string;
  section: { assigned_to: string | null; report: { status: string } | null } | null;
};

let row: Row | null;

function file(parseStatus: string, meta: ParseMeta | null, reportStatus = "draft"): Row {
  return {
    id: FILE_ID,
    workspace_id: WORKSPACE_ID,
    storage_path: CLAIM.storage_path,
    file_name: CLAIM.file_name,
    parse_status: parseStatus,
    parse_meta: meta,
    updated_at: SEEN,
    section: { assigned_to: EXPERT, report: { status: reportStatus } },
  };
}

function fakeClient() {
  const query = {
    select: () => query,
    eq: () => query,
    not: () => query,
    maybeSingle: async () => ({ data: row, error: null }),
  };
  return { from: () => query };
}

beforeEach(() => {
  row = file("parsed", CUT);
  vi.mocked(createClient)
    .mockReset()
    .mockResolvedValue(fakeClient() as never);
  vi.mocked(requireWorkspaceRole).mockReset().mockResolvedValue({ userId: EXPERT, role: "expert" });
  vi.mocked(workspaceIsWritable).mockReset().mockResolvedValue(true);
  vi.mocked(claimParse).mockReset().mockResolvedValue(CLAIM);
  vi.mocked(runParse).mockReset();
  vi.mocked(after).mockReset();
});

describe("retryParse", () => {
  it("reads a failed file again", async () => {
    row = file("failed", null);
    expect(await retryParse(FILE_ID)).toEqual({ ok: true });
    expect(claimParse).toHaveBeenCalledWith(FILE_ID, WORKSPACE_ID, { kept: false });
    expect(after).toHaveBeenCalledOnce();
  });

  // KRB-282: today's limits may read whole a file cut under the old ones.
  it("reads a file read in part again, while it is still the one the page showed", async () => {
    expect(await retryParse(FILE_ID)).toEqual({ ok: true });
    expect(claimParse).toHaveBeenCalledWith(FILE_ID, WORKSPACE_ID, { kept: false, readInPartAt: SEEN });
    // The read runs once the action has answered.
    const task = vi.mocked(after).mock.calls[0]?.[0];
    if (typeof task === "function") await task();
    expect(runParse).toHaveBeenCalledWith(CLAIM);
  });

  it("does the same for a PDF whose pages were not all read", async () => {
    row = file("parsed", { ...WHOLE, kind: "pdf", pages: 400, pagesRead: 300 });
    expect(await retryParse(FILE_ID)).toEqual({ ok: true });
    expect(claimParse).toHaveBeenCalledWith(FILE_ID, WORKSPACE_ID, { kept: false, readInPartAt: SEEN });
  });

  it("does not ask to claim a file read whole", async () => {
    row = file("parsed", WHOLE);
    vi.mocked(claimParse).mockResolvedValue(null);
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "busy" });
    expect(claimParse).toHaveBeenCalledWith(FILE_ID, WORKSPACE_ID, { kept: false });
    expect(after).not.toHaveBeenCalled();
  });

  it("says busy when the file changed since the page showed it", async () => {
    vi.mocked(claimParse).mockResolvedValue(null);
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "busy" });
    expect(after).not.toHaveBeenCalled();
  });

  it("keeps a file read in part from people who can't edit its section", async () => {
    vi.mocked(requireWorkspaceRole).mockResolvedValue({ userId: "someone-else", role: "expert" });
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "forbidden" });
    vi.mocked(requireWorkspaceRole).mockResolvedValue({ userId: EXPERT, role: "viewer" });
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "forbidden" });
    vi.mocked(requireWorkspaceRole).mockResolvedValue(null);
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "forbidden" });
    expect(claimParse).not.toHaveBeenCalled();
  });

  it("lets a manager read again a file read in part in any section", async () => {
    vi.mocked(requireWorkspaceRole).mockResolvedValue({ userId: "manager", role: "admin" });
    expect(await retryParse(FILE_ID)).toEqual({ ok: true });
  });

  it("refuses a file read in part in a final report or a read-only workspace", async () => {
    row = file("parsed", CUT, "final");
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "reportFinal" });
    row = file("parsed", CUT);
    vi.mocked(workspaceIsWritable).mockResolvedValue(false);
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "readOnly" });
    expect(claimParse).not.toHaveBeenCalled();
  });

  it("refuses a forged id or a file nobody can see", async () => {
    expect(await retryParse("not-an-id")).toEqual({ ok: false, error: "forbidden" });
    row = null;
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "forbidden" });
    expect(claimParse).not.toHaveBeenCalled();
  });

  it("still leaves alone a skipped file that would only be skipped again", async () => {
    row = { ...file("skipped", { ...WHOLE, kind: "pdf", reason: "noText" }), file_name: "scan.pdf" };
    expect(await retryParse(FILE_ID)).toEqual({ ok: false, error: "forbidden" });
    expect(claimParse).not.toHaveBeenCalled();
  });
});
