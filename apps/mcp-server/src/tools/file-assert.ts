import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { getSandbox } from "../runtime/sandbox.js";
import { isPathAllowed } from "../security/filesystem-policy.js";
import { evaluate } from "../testing/assertions.js";

export const FileAssertInputSchema = z.object({
  sandbox_id: z.string(),
  path: z.string(),
  kind: z.enum(["exists", "not_exists", "equals", "contains", "matches", "json_schema"]),
  expected: z.string().optional(),
  schema: z.unknown().optional(),
});

export type FileAssertInput = z.infer<typeof FileAssertInputSchema>;

export async function fileAssert(input: FileAssertInput) {
  const sb = getSandbox(input.sandbox_id);
  const abs = path.isAbsolute(input.path) ? input.path : path.join(sb.spec.workspace, input.path);
  const allow = isPathAllowed(abs, sb.spec.workspace);
  if (!allow.allowed) return { passed: false, kind: input.kind, message: `path denied: ${allow.reason}` };

  const exists = await fs
    .access(abs)
    .then(() => true)
    .catch(() => false);
  if (input.kind === "exists") return { passed: exists, kind: input.kind, message: exists ? "exists" : "missing" };
  if (input.kind === "not_exists")
    return { passed: !exists, kind: input.kind, message: !exists ? "absent" : "exists but expected absent" };
  if (!exists) return { passed: false, kind: input.kind, message: `file not found: ${abs}` };

  const content = await fs.readFile(abs, "utf8");
  if (input.kind === "equals") return evaluate({ kind: "equals", actual: content, expected: input.expected });
  if (input.kind === "contains") return evaluate({ kind: "contains", actual: content, expected: input.expected });
  if (input.kind === "matches") return evaluate({ kind: "matches", actual: content, expected: input.expected });
  if (input.kind === "json_schema") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (err) {
      return { passed: false, kind: input.kind, message: `invalid JSON: ${err instanceof Error ? err.message : err}` };
    }
    return evaluate({ kind: "json_schema", actual: parsed, schema: input.schema });
  }
  return { passed: false, kind: input.kind, message: "unknown kind" };
}
