import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { startProcess, stopProcess, getProcessLogs, type ManagedProcess } from "../execution/process-manager.js";
import { runCommand } from "../execution/command-executor.js";

export const ServiceStartInputSchema = z.object({
  sandbox_id: z.string(),
  name: z.string().describe("logical name, e.g. postgres, redis, api"),
  kind: z.enum(["compose", "docker", "process"]).default("process"),
  command: z.string().optional().describe("required when kind=process"),
  composeFile: z.string().optional(),
  composeService: z.string().optional(),
  image: z.string().optional(),
  ports: z.array(z.string()).optional(),
  env: z.record(z.string()).optional(),
  healthcheck: z.string().url().optional(),
  timeout_seconds: z.number().int().positive().optional(),
});

export type ServiceStartInput = z.infer<typeof ServiceStartInputSchema>;

export async function serviceStart(input: ServiceStartInput) {
  const sb = getSandbox(input.sandbox_id);
  if (input.kind === "process") {
    if (!input.command) throw new Error("command required for kind=process");
    const proc = await startProcess(sb, {
      command: input.command,
      env: input.env,
      healthcheck: input.healthcheck,
      timeoutSeconds: input.timeout_seconds,
    });
    sb.services.set(input.name, proc);
    return { name: input.name, kind: input.kind, status: proc.status, process_id: proc.id, pid: proc.pid };
  }
  if (input.kind === "compose") {
    const file = input.composeFile ?? "docker-compose.yml";
    const svc = input.composeService ?? input.name;
    const r = await runCommand(sb, {
      command: `docker compose -f ${file} up -d ${svc}`,
      timeoutSeconds: input.timeout_seconds ?? 120,
    });
    sb.services.set(input.name, { kind: "compose", file, service: svc });
    return { name: input.name, kind: input.kind, status: r.status, stdout: r.stdout, stderr: r.stderr };
  }
  if (input.kind === "docker") {
    const image = input.image;
    if (!image) throw new Error("image required for kind=docker");
    const portFlags = (input.ports ?? []).map((p) => `-p ${p}`).join(" ");
    const envFlags = Object.entries(input.env ?? {})
      .map(([k, v]) => `-e ${k}=${JSON.stringify(v)}`)
      .join(" ");
    const containerName = `${sb.id}-${input.name}`;
    const cmd = `docker run -d --rm --name ${containerName} ${portFlags} ${envFlags} ${image}`;
    const r = await runCommand(sb, { command: cmd, timeoutSeconds: input.timeout_seconds ?? 60 });
    sb.services.set(input.name, { kind: "docker", container: containerName });
    return {
      name: input.name,
      kind: input.kind,
      status: r.status,
      container: containerName,
      stdout: r.stdout,
      stderr: r.stderr,
    };
  }
  throw new Error(`unsupported kind: ${input.kind satisfies never}`);
}

export const ServiceStopInputSchema = z.object({ sandbox_id: z.string(), name: z.string() });
export type ServiceStopInput = z.infer<typeof ServiceStopInputSchema>;

export async function serviceStop(input: ServiceStopInput) {
  const sb = getSandbox(input.sandbox_id);
  const svc = sb.services.get(input.name);
  if (!svc) return { name: input.name, status: "not_found" };
  const proc = svc as ManagedProcess;
  if (proc.child) {
    await stopProcess(sb, proc.id);
  } else if ((svc as { kind?: string }).kind === "docker") {
    await runCommand(sb, { command: `docker stop ${(svc as { container: string }).container}` });
  } else if ((svc as { kind?: string }).kind === "compose") {
    const s = svc as { file: string; service: string };
    await runCommand(sb, { command: `docker compose -f ${s.file} stop ${s.service}` });
  }
  sb.services.delete(input.name);
  return { name: input.name, status: "stopped" };
}

export const ServiceLogsInputSchema = z.object({
  sandbox_id: z.string(),
  name: z.string(),
  tail: z.number().int().positive().optional(),
});
export type ServiceLogsInput = z.infer<typeof ServiceLogsInputSchema>;

export async function serviceLogs(input: ServiceLogsInput) {
  const sb = getSandbox(input.sandbox_id);
  const svc = sb.services.get(input.name);
  if (!svc) throw new Error(`service not found: ${input.name}`);
  const proc = svc as ManagedProcess;
  if (proc.child) {
    return getProcessLogs(sb, proc.id, input.tail);
  }
  if ((svc as { kind?: string }).kind === "docker") {
    const r = await runCommand(sb, {
      command: `docker logs --tail ${input.tail ?? 200} ${(svc as { container: string }).container}`,
    });
    return { stdout: r.stdout, stderr: r.stderr, status: r.status };
  }
  if ((svc as { kind?: string }).kind === "compose") {
    const s = svc as { file: string; service: string };
    const r = await runCommand(sb, {
      command: `docker compose -f ${s.file} logs --tail ${input.tail ?? 200} ${s.service}`,
    });
    return { stdout: r.stdout, stderr: r.stderr, status: r.status };
  }
  throw new Error("cannot fetch logs for service");
}
