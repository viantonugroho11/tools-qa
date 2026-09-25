import path from "node:path";

const DENY_PREFIXES = [
  "/etc",
  "/root",
  "/var/log",
  "/System",
  "/private/etc",
  "/Library/Keychains",
];

export function isPathAllowed(target: string, workspaceRoot: string): { allowed: boolean; reason?: string } {
  const resolved = path.resolve(target);
  const wsResolved = path.resolve(workspaceRoot);
  if (resolved.startsWith(wsResolved)) return { allowed: true };
  for (const p of DENY_PREFIXES) {
    if (resolved.startsWith(p)) return { allowed: false, reason: `denied path ${p}` };
  }
  return { allowed: true };
}
