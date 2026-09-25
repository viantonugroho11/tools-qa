import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { runTest } from "../execution/test-runner.js";

export const TestRunInputSchema = z.object({
  sandbox_id: z.string(),
  type: z.enum(["unit", "integration", "api", "e2e", "custom"]),
  command: z.string(),
  timeout_seconds: z.number().int().positive().optional(),
  name: z.string().optional(),
});

export type TestRunInput = z.infer<typeof TestRunInputSchema>;

export async function testRun(input: TestRunInput) {
  const sb = getSandbox(input.sandbox_id);
  const r = await runTest(sb, {
    type: input.type,
    command: input.command,
    timeoutSeconds: input.timeout_seconds,
    name: input.name,
  });
  return r;
}
