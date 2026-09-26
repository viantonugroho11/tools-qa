import { z } from "zod";

export const ServerConfigSchema = z.object({
  defaultRuntime: z.enum(["process", "docker"]).default("process"),
  defaultTimeoutSeconds: z.number().int().positive().default(300),
  maxProcesses: z.number().int().positive().default(16),
  artifactsDir: z.string().default(".sandbox/artifacts"),
  allowProduction: z.boolean().default(false),
  network: z
    .object({
      mode: z.enum(["none", "restricted", "open"]).default("restricted"),
      allowHosts: z.array(z.string()).default([]),
    })
    .default({}),
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

export function loadConfig(): ServerConfig {
  const raw = {
    defaultRuntime: process.env.AI_SELF_TEST_RUNTIME,
    defaultTimeoutSeconds: process.env.AI_SELF_TEST_TIMEOUT ? Number(process.env.AI_SELF_TEST_TIMEOUT) : undefined,
    artifactsDir: process.env.AI_SELF_TEST_ARTIFACTS_DIR,
    allowProduction: process.env.AI_SELF_TEST_ALLOW_PROD === "1",
    network: {
      mode: process.env.AI_SELF_TEST_NETWORK_MODE,
      allowHosts: process.env.AI_SELF_TEST_ALLOW_HOSTS
        ? process.env.AI_SELF_TEST_ALLOW_HOSTS.split(",")
            .map((h) => h.trim())
            .filter(Boolean)
        : undefined,
    },
  };
  const cleaned = JSON.parse(JSON.stringify(raw, (_, v) => (v === undefined ? undefined : v)));
  return ServerConfigSchema.parse(cleaned);
}
