export type NetworkMode = "none" | "restricted" | "open";

export interface NetworkPolicy {
  mode: NetworkMode;
  allowHosts: string[];
}

export const DEFAULT_ALLOW = ["localhost", "127.0.0.1", "::1", "[::1]", "host.docker.internal"];

/**
 * Allowlist entries are exact hostnames, or `*.example.com` wildcards which match
 * any subdomain (but not the apex).
 */
export function hostMatches(host: string, entry: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  const e = entry.toLowerCase().trim();
  if (e.startsWith("*.")) return h.endsWith(e.slice(1)) && h.length > e.length - 1;
  return h === e;
}

/** Named presets usable inside allowHosts, e.g. `@package-registries`. */
export const HOST_PRESETS: Record<string, string[]> = {
  "@package-registries": [
    "registry.npmjs.org",
    "registry.yarnpkg.com",
    "proxy.golang.org",
    "sum.golang.org",
    "pypi.org",
    "files.pythonhosted.org",
    "repo.maven.apache.org",
    "crates.io",
    "static.crates.io",
    "index.crates.io",
  ],
  "@github": ["github.com", "*.github.com", "*.githubusercontent.com", "codeload.github.com"],
  "@playwright": ["playwright.azureedge.net", "*.playwright.dev", "cdn.playwright.dev"],
};

export function expandHosts(hosts: string[]): string[] {
  return hosts.flatMap((h) => HOST_PRESETS[h.trim()] ?? [h]);
}

export function evaluateHost(host: string, policy: NetworkPolicy): { allowed: boolean; reason?: string } {
  if (policy.mode === "open") return { allowed: true };
  if (policy.mode === "none") return { allowed: false, reason: "network disabled" };
  for (const entry of [...DEFAULT_ALLOW, ...expandHosts(policy.allowHosts)]) {
    if (hostMatches(host, entry)) return { allowed: true };
  }
  return { allowed: false, reason: `host ${host} not in allowlist` };
}
