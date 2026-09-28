import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { baselineSave, diffReports, reportDiff, ticketKey } from "../../src/tools/baseline.js";
import { sandboxCreate } from "../../src/tools/sandbox-create.js";
import { sandboxDestroy } from "../../src/tools/sandbox-destroy.js";
import { loadConfig } from "../../src/config/config.js";
import { tmpWorkspace } from "../helpers.js";

const run = (status: string, ac: Array<[string, string, string?]>) => ({
  status,
  checks: [{ name: "unit", type: "unit", status: "passed" }],
  ticket: { key: "MM-2527" },
  ac_matrix: ac.map(([id, st, criterion]) => ({ id, status: st, criterion: criterion ?? id })),
});

describe("ticketKey", () => {
  it("is filename-safe", () => {
    expect(ticketKey("MM-2527", "feat/MM-2527-rac segmentation")).toBe("MM-2527@feat-MM-2527-rac-segmentation");
    expect(ticketKey("MM-1", undefined)).toBe("MM-1@detached");
  });
});

describe("diffReports AC", () => {
  it("reports AC regressions, fixes, additions, removals and reworded criteria", () => {
    const d = diffReports(
      run("passed", [
        ["AC-1", "passed"],
        ["AC-2", "failed"],
        ["AC-3", "passed", "old text"],
        ["AC-4", "manual"],
      ]),
      run("failed", [
        ["AC-1", "failed"],
        ["AC-2", "passed"],
        ["AC-3", "passed", "new text"],
        ["AC-5", "not_covered"],
      ]),
    );
    expect(d.ac).toMatchObject({
      regressions: [{ id: "AC-1", from: "passed", to: "failed" }],
      fixed: [{ id: "AC-2", from: "failed", to: "passed" }],
      added: [{ id: "AC-5", status: "not_covered" }],
      removed: [{ id: "AC-4", status: "manual" }],
      criterion_changed: ["AC-3"],
    });
    expect(d.ac?.ticket_changed).toBeUndefined();
  });
  it("omits the AC block for reports without a matrix", () => {
    const plain = { checks: [{ name: "a", type: "unit", status: "passed" }] };
    expect(diffReports(plain, plain).ac).toBeUndefined();
  });
});

describe("baseline per ticket", () => {
  it("defaults the key to <ticket>@<branch>, keeps a per-ticket latest, and flags AC regressions", async () => {
    const ws = await tmpWorkspace();
    execFileSync("git", ["init", "-q", "-b", "feat/MM-2527-rac"], { cwd: ws });
    const sb = await sandboxCreate({ workspace: ws }, loadConfig(process.env));
    try {
      const saved = await baselineSave({ sandbox_id: sb.sandbox_id, report: run("passed", [["AC-1", "passed"]]) });
      expect(saved.key).toBe("MM-2527@feat-MM-2527-rac");
      await fs.access(path.join(ws, ".sandbox/history/MM-2527@latest.json"));
      const d = await reportDiff({
        sandbox_id: sb.sandbox_id,
        base: "MM-2527@latest",
        head: run("passed", [["AC-1", "not_covered"]]),
      });
      // All checks unchanged, but the ticket lost an AC: that is a regression.
      expect(d.regressions).toEqual([]);
      expect(d.has_regressions).toBe(true);
    } finally {
      await sandboxDestroy({ sandbox_id: sb.sandbox_id });
    }
  });
});
