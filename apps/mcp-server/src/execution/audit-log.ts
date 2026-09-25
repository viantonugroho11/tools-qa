import fs from "node:fs";
import path from "node:path";
import type { Sandbox } from "../runtime/sandbox.js";

export interface AuditEntry {
  kind: string;
  [k: string]: unknown;
}

export function audit(sb: Sandbox, entry: AuditEntry): void {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    sandbox_id: sb.id,
    ...entry,
  });
  const file = path.join(sb.spec.artifactsDir, "audit.log");
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, line + "\n");
  } catch {
    /* audit best-effort */
  }
}
