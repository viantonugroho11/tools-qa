export type NetworkMode = "none" | "restricted" | "open";

export interface NetworkPolicy {
  mode: NetworkMode;
  allowHosts: string[];
}

const DEFAULT_ALLOW = ["localhost", "127.0.0.1", "::1", "host.docker.internal"];

export function evaluateHost(host: string, policy: NetworkPolicy): { allowed: boolean; reason?: string } {
  if (policy.mode === "open") return { allowed: true };
  if (policy.mode === "none") return { allowed: false, reason: "network disabled" };
  const combined = new Set([...DEFAULT_ALLOW, ...policy.allowHosts]);
  if (combined.has(host)) return { allowed: true };
  return { allowed: false, reason: `host ${host} not in allowlist` };
}
