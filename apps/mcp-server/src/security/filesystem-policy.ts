import path from "node:path";

const DENY_PREFIXES = ["/etc", "/root", "/var/log", "/System", "/private/etc", "/Library/Keychains"];

/** True when `child` is `parent` or lives underneath it (segment-aware, not string-prefix). */
export function isWithin(child: string, parent: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function isPathAllowed(target: string, workspaceRoot: string): { allowed: boolean; reason?: string } {
  const resolved = path.resolve(target);
  if (isWithin(resolved, workspaceRoot)) return { allowed: true };
  for (const p of DENY_PREFIXES) {
    if (isWithin(resolved, p)) return { allowed: false, reason: `denied path ${p}` };
  }
  return { allowed: true };
}

/** Resolve `rel` against the workspace and refuse anything that escapes it. */
export function resolveInWorkspace(workspaceRoot: string, rel: string): string {
  const abs = path.resolve(workspaceRoot, rel);
  if (!isWithin(abs, workspaceRoot)) {
    throw new Error(`path escapes sandbox workspace: ${rel}`);
  }
  return abs;
}
