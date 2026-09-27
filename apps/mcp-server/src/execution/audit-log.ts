import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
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

/**
 * Stable SHA-256 of a tool input. The audit log stores this instead of the raw
 * input so it is inspectable (same input → same hash) without leaking secrets.
 */
export function hashInput(input: unknown): string {
  return createHash("sha256").update(stableStringify(input)).digest("hex");
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "undefined";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .filter((k) => obj[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}
