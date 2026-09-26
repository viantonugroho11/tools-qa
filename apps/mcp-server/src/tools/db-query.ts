import { z } from "zod";
import path from "node:path";
import { getSandbox } from "../runtime/sandbox.js";
import { isPathAllowed } from "../security/filesystem-policy.js";
import { checkProductionUrl } from "../security/command-policy.js";

export const DbQueryInputSchema = z.object({
  sandbox_id: z.string(),
  engine: z.literal("sqlite"),
  connection: z.object({ file: z.string() }),
  sql: z.string(),
  params: z.array(z.unknown()).optional(),
});

export type DbQueryInput = z.infer<typeof DbQueryInputSchema>;

export async function dbQuery(input: DbQueryInput) {
  const sb = getSandbox(input.sandbox_id);
  const file = path.isAbsolute(input.connection.file)
    ? input.connection.file
    : path.join(sb.spec.workspace, input.connection.file);

  if (/prod/i.test(file)) {
    return { error: "database path looks like production", blocked: true };
  }
  const prodCheck = checkProductionUrl(file);
  if (!prodCheck.allowed) return { error: prodCheck.reason, blocked: true };
  const pathCheck = isPathAllowed(file, sb.spec.workspace);
  if (!pathCheck.allowed) return { error: pathCheck.reason, blocked: true };

  let Database: new (path: string) => {
    prepare: (sql: string) => {
      all: (...args: unknown[]) => unknown[];
      run: (...args: unknown[]) => { changes: number; lastInsertRowid: bigint | number };
    };
    close: () => void;
  };
  try {
    const mod = (await import("better-sqlite3" as string)) as { default: typeof Database };
    Database = mod.default;
  } catch (err) {
    return {
      status: "not_run",
      reason: `better-sqlite3 not installed: ${err instanceof Error ? err.message : err}`,
    };
  }
  const started = Date.now();
  const db = new Database(file);
  try {
    const trimmed = input.sql.trim();
    const isSelect = /^\s*(select|pragma|with)\b/i.test(trimmed);
    if (isSelect) {
      const stmt = db.prepare(trimmed);
      const rows = stmt.all(...(input.params ?? []));
      return { rows, rowCount: rows.length, durationMs: Date.now() - started };
    }
    const info = db.prepare(trimmed).run(...(input.params ?? []));
    return {
      rows: [],
      rowCount: info.changes,
      lastInsertRowid: Number(info.lastInsertRowid),
      durationMs: Date.now() - started,
    };
  } finally {
    db.close();
  }
}
