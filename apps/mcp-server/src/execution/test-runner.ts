import type { Sandbox } from "../runtime/sandbox.js";
import { runCommand } from "./command-executor.js";
import type { TestResult, TestType } from "../testing/test-result.js";
import { randomBytes } from "node:crypto";

export interface TestRunOptions {
  type: TestType;
  command: string;
  timeoutSeconds?: number;
  name?: string;
}

export async function runTest(sb: Sandbox, opts: TestRunOptions): Promise<TestResult> {
  const r = await runCommand(sb, { command: opts.command, timeoutSeconds: opts.timeoutSeconds });
  const status = r.status === "passed" ? "passed" : r.status === "timeout" ? "blocked" : "failed";
  return {
    id: `t_${randomBytes(4).toString("hex")}`,
    name: opts.name ?? opts.command.slice(0, 80),
    type: opts.type,
    status,
    exitCode: r.exitCode ?? undefined,
    stdout: r.stdout,
    stderr: r.stderr,
    durationMs: r.durationMs,
    failures:
      status === "failed"
        ? [{ message: r.stderr.split("\n").slice(-20).join("\n") || `exit ${r.exitCode}` }]
        : undefined,
  };
}
