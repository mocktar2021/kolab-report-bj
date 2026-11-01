import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The nightly evals skip a night with no AI change since the last full run
// (KRB-223, KRB-269). They must watch every file the PR gate watches, or a
// change merged through the gate would never get a full run.
const gate = readFileSync(".github/workflows/evals-pr.yml", "utf8");
const nightly = readFileSync(".github/workflows/evals.yml", "utf8");

/** The `paths` filter of the PR gate, without its own workflow file. */
function gatePaths(): string[] {
  const block = gate.split(/^ {4}paths:\n/m)[1] ?? "";
  const paths: string[] = [];
  for (const line of block.split("\n")) {
    const path = /^ {6}- "(.+)"$/.exec(line)?.[1];
    if (!path) break;
    paths.push(path);
  }
  // A "!" entry takes files out of the one before it (KRB-272).
  return paths.filter((path) => path !== ".github/workflows/evals-pr.yml" && !path.startsWith("!"));
}

/** The script of the PR gate's step that decides whether the PR runs the evals. */
function gateCheck(): string {
  const start = gate.indexOf("- name: Check what the PR changes");
  const end = gate.indexOf("- name:", start + 1);
  return start >= 0 && end > start ? gate.slice(start, end) : "";
}

/** The script of the nightly step that decides whether the night runs. */
function nightlyCheck(): string {
  const start = nightly.indexOf("- name: Check what changed since the last run");
  const end = nightly.indexOf("\n  evals:\n");
  return start >= 0 && end > start ? nightly.slice(start, end) : "";
}

describe("nightly evals scope", () => {
  it("reads the PR gate's paths", () => {
    expect(gatePaths()).toContain("src/lib/ai/generate.ts");
    expect(nightlyCheck()).toContain("git diff");
  });

  it("watches every file the PR gate watches", () => {
    const check = nightlyCheck();
    const missing = gatePaths()
      .map((path) => path.replace(/\/\*\*$/, ""))
      .filter((path) => !check.includes(path));
    expect(missing).toEqual([]);
  });

  it("compares the settings in the job name it gives the golden set", () => {
    expect(nightly).toContain("'Golden set' }} (settings ${{ needs.scope.outputs.settings }})");
    expect(nightlyCheck()).toContain('"Golden set (settings $SETTINGS)"');
  });

  it("takes a full manual run as a base, never a partial one", () => {
    const check = nightlyCheck();
    expect(check).toContain('.event == "workflow_dispatch"');
    expect(check).toContain("branch=$BRANCH");
    expect(check).toContain('startswith("Golden set, partial") | not');
    // The job is partial with a case list, without the judge or on another tier.
    expect(nightly).toContain("inputs.cases != ''");
    expect(nightly).toContain("inputs.judge == 'no'");
    expect(nightly).toContain("inputs.tier != 'template'");
    expect(nightly).toContain("'Golden set, partial'");
  });

  it("does not run a night for a new baseline alone", () => {
    expect(nightlyCheck()).toContain("':(exclude)evals/baseline'");
  });

  it("leaves the Markdown pages and the baseline out of the PR gate and the night (KRB-272)", () => {
    expect(gate).toContain('- "!evals/**/*.md"');
    expect(gate).toContain('- "!evals/baseline/**"');
    for (const check of [gateCheck(), nightlyCheck()]) {
      expect(check).toContain("':(exclude)evals/*.md'");
      expect(check).toContain("':(exclude)evals/baseline'");
    }
  });
});
