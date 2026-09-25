import { z } from "zod";
import type { TestResult, Artifact } from "../testing/test-result.js";

export const ReportInputSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      type: z.enum(["unit", "integration", "api", "e2e", "custom"]),
      status: z.enum(["passed", "failed", "not_run", "blocked", "unknown"]),
      durationMs: z.number().optional(),
      exitCode: z.number().optional(),
      failures: z
        .array(z.object({ message: z.string(), location: z.string().optional() }))
        .optional(),
      artifacts: z
        .array(
          z.object({
            name: z.string(),
            path: z.string(),
            contentType: z.string().optional(),
            sizeBytes: z.number().optional(),
          }),
        )
        .optional(),
    }),
  ),
  evidence: z.array(z.object({ kind: z.string(), data: z.unknown(), timestamp: z.string() })).optional(),
  notes: z.string().optional(),
});

export type ReportInput = z.infer<typeof ReportInputSchema>;

export function report(input: ReportInput) {
  const results = input.results as TestResult[];
  const total = results.length;
  const summary = {
    total,
    passed: results.filter((r) => r.status === "passed").length,
    failed: results.filter((r) => r.status === "failed").length,
    not_run: results.filter((r) => r.status === "not_run").length,
    blocked: results.filter((r) => r.status === "blocked").length,
    unknown: results.filter((r) => r.status === "unknown").length,
  };
  const status: "passed" | "failed" | "partially_verified" =
    summary.failed > 0
      ? "failed"
      : summary.not_run > 0 || summary.blocked > 0 || summary.unknown > 0
        ? "partially_verified"
        : "passed";
  const failures = results
    .filter((r) => r.status === "failed")
    .map((r) => ({ id: r.id, name: r.name, type: r.type, failures: r.failures ?? [] }));
  const artifacts: Artifact[] = results.flatMap((r) => r.artifacts ?? []);
  return {
    status,
    summary,
    checks: results.map((r) => ({ id: r.id, name: r.name, type: r.type, status: r.status, durationMs: r.durationMs })),
    failures,
    artifacts,
    evidence: input.evidence ?? [],
    notes: input.notes,
  };
}
