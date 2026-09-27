import { z } from "zod";
import { createSandbox, destroySandbox } from "../runtime/sandbox.js";
import type { ServerConfig } from "../config/config.js";
import { mergeLimits } from "../runtime/resource-limits.js";
import { dockerAvailable } from "../runtime/docker-runtime.js";
import { startEgressProxy } from "../security/egress-proxy.js";
import { record } from "../execution/timeline.js";
import { audit } from "../execution/audit-log.js";
import { metrics } from "../observability/metrics.js";

export const SandboxCreateInputSchema = z.object({
  workspace: z.string(),
  runtime: z.enum(["process", "docker"]).optional(),
  network: z.enum(["none", "restricted", "open"]).optional(),
  allowHosts: z
    .array(z.string())
    .optional()
    .describe("Exact hosts, '*.example.com' wildcards, or presets: @package-registries, @github, @playwright"),
  timeoutSeconds: z.number().int().positive().optional(),
  cache: z
    .boolean()
    .optional()
    .describe("Share package-manager caches across sandboxes (docker runtime). Default true."),
  ports: z
    .array(z.number().int().min(1).max(65535))
    .optional()
    .describe("docker runtime: container ports to publish on the host loopback, e.g. [4210]"),
  egressProxy: z
    .boolean()
    .optional()
    .describe("Route sandbox HTTP(S) through an allowlist-enforcing proxy when network=restricted. Default true."),
});

export type SandboxCreateInput = z.infer<typeof SandboxCreateInputSchema>;

export async function sandboxCreate(input: SandboxCreateInput, cfg: ServerConfig) {
  const runtime = input.runtime ?? cfg.defaultRuntime;
  if (runtime === "docker" && !dockerAvailable()) {
    throw new Error(
      "docker runtime requested but the docker daemon is unavailable. Start Docker, or use runtime: 'process'.",
    );
  }
  const network = {
    mode: input.network ?? cfg.network.mode,
    allowHosts: input.allowHosts ?? cfg.network.allowHosts,
  };
  const sb = await createSandbox({
    workspace: input.workspace,
    runtime,
    network,
    limits: mergeLimits({ timeoutSeconds: input.timeoutSeconds ?? cfg.defaultTimeoutSeconds }),
    artifactsDir: cfg.artifactsDir,
    docker: { ...cfg.docker, proxyHost: cfg.proxy.containerHost },
    cacheDir: (input.cache ?? cfg.cache.enabled) ? cfg.cache.dir : undefined,
    retryBudget: cfg.retryBudget,
    ports: input.ports,
    allowProduction: cfg.allowProduction,
  });

  const wantProxy = (input.egressProxy ?? cfg.proxy.enabled) && network.mode === "restricted";
  if (wantProxy) {
    try {
      sb.proxy = await startEgressProxy({
        policy: network,
        host: cfg.proxy.bindHost,
        allowProduction: cfg.allowProduction,
        onDecision: (d) => {
          if (!d.allowed) {
            metrics.policyDenials.inc({ kind: "egress" });
            record(sb, "egress_denied", { host: d.host, port: d.port, reason: d.reason });
            audit(sb, { kind: "egress_denied", host: d.host, port: d.port, reason: d.reason });
          }
        },
      });
    } catch (err) {
      await destroySandbox(sb.id);
      throw new Error(`failed to start egress proxy: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  record(sb, "sandbox_created", {
    runtime,
    network: network.mode,
    egress_proxy: sb.proxy ? `${sb.proxy.host}:${sb.proxy.port}` : null,
  });
  return {
    sandbox_id: sb.id,
    status: "ready",
    workspace: sb.spec.workspace,
    runtime: sb.spec.runtime,
    network: network.mode,
    egress_proxy: sb.proxy ? { host: sb.proxy.host, port: sb.proxy.port } : undefined,
    artifacts_dir: sb.spec.artifactsDir,
  };
}
