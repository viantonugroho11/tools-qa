import { z } from "zod";
import { createSandbox } from "../runtime/sandbox.js";
import type { ServerConfig } from "../config/config.js";
import { mergeLimits } from "../runtime/resource-limits.js";
import { dockerAvailable } from "../runtime/docker-runtime.js";

export const SandboxCreateInputSchema = z.object({
  workspace: z.string(),
  runtime: z.enum(["process", "docker"]).optional(),
  network: z.enum(["none", "restricted", "open"]).optional(),
  allowHosts: z.array(z.string()).optional(),
  timeoutSeconds: z.number().int().positive().optional(),
});

export type SandboxCreateInput = z.infer<typeof SandboxCreateInputSchema>;

export async function sandboxCreate(input: SandboxCreateInput, cfg: ServerConfig) {
  const runtime = input.runtime ?? cfg.defaultRuntime;
  if (runtime === "docker" && !dockerAvailable()) {
    throw new Error(
      "docker runtime requested but the docker daemon is unavailable. Start Docker, or use runtime: 'process'.",
    );
  }
  const sb = await createSandbox({
    workspace: input.workspace,
    runtime,
    network: {
      mode: input.network ?? cfg.network.mode,
      allowHosts: input.allowHosts ?? cfg.network.allowHosts,
    },
    limits: mergeLimits({ timeoutSeconds: input.timeoutSeconds ?? cfg.defaultTimeoutSeconds }),
    artifactsDir: cfg.artifactsDir,
  });
  return { sandbox_id: sb.id, status: "ready", workspace: sb.spec.workspace, runtime: sb.spec.runtime };
}
