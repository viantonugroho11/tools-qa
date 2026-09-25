import { describe, it, expect } from "vitest";
import { report } from "../../src/tools/report.js";

describe("report aggregation", () => {
  it("reports passed when all pass", () => {
    const r = report({
      results: [
        { id: "1", name: "a", type: "unit", status: "passed" },
        { id: "2", name: "b", type: "e2e", status: "passed" },
      ],
    });
    expect(r.status).toBe("passed");
    expect(r.summary).toMatchObject({ total: 2, passed: 2, failed: 0 });
  });
  it("reports failed when any fail", () => {
    const r = report({
      results: [
        { id: "1", name: "a", type: "unit", status: "passed" },
        { id: "2", name: "b", type: "e2e", status: "failed", failures: [{ message: "boom" }] },
      ],
    });
    expect(r.status).toBe("failed");
    expect(r.failures).toHaveLength(1);
  });
  it("reports partially_verified when e2e not_run", () => {
    const r = report({
      results: [
        { id: "1", name: "a", type: "unit", status: "passed" },
        { id: "2", name: "b", type: "e2e", status: "not_run" },
      ],
    });
    expect(r.status).toBe("partially_verified");
  });
});
