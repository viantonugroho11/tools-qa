import { execFileSync, spawn } from "node:child_process";
import type { Sandbox } from "./sandbox.js";

const containers = new Map<string, string>(); // sandbox_id -> container name

export function dockerAvailable(): boolean {
  try {
    execFileSync("docker", ["info"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

export function containerName(sb: Sandbox): string {
  return `aist-${sb.id}`;
}

/**
 * Ensure a long-lived container exists for this sandbox, workspace mounted at
 * /workspace. Hardening flags applied: read-only root, dropped caps,
 * no-new-privileges, tmpfs /tmp, resource limits.
 */
export function ensureContainer(sb: Sandbox): string {
  const existing = containers.get(sb.id);
  if (existing) return existing;
  if (!dockerAvailable()) {
    throw new Error("docker runtime requested but docker daemon is unavailable");
  }
  const name = containerName(sb);
  const limits = sb.spec.limits;
  const netFlag = sb.spec.network.mode === "none" ? ["--network", "none"] : [];
  const args = [
    "run",
    "-d",
    "--name",
    name,
    "--workdir",
    "/workspace",
    "-v",
    `${sb.spec.workspace}:/workspace`,
    "--read-only",
    "--tmpfs",
    "/tmp:rw,exec,size=512m",
    "--tmpfs",
    "/workspace/.sandbox:rw,size=512m",
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--pids-limit",
    String(limits.maxProcesses),
    "--memory",
    `${limits.memoryMb}m`,
    "--cpus",
    String(limits.cpuCores),
    ...netFlag,
    "aist-sandbox:latest",
    "sleep",
    "infinity",
  ];
  try {
    execFileSync("docker", args, { stdio: "pipe" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/Unable to find image|No such image|manifest unknown/i.test(msg)) {
      throw new Error(
        "docker runtime image 'aist-sandbox:latest' not found. Build it: docker build -t aist-sandbox:latest docker/sandbox",
      );
    }
    throw new Error(`failed to start sandbox container: ${msg}`);
  }
  containers.set(sb.id, name);
  return name;
}

export function destroyContainer(sb: Sandbox): void {
  const name = containers.get(sb.id);
  if (!name) return;
  try {
    execFileSync("docker", ["rm", "-f", name], { stdio: "ignore" });
  } catch {
    /* best-effort */
  }
  containers.delete(sb.id);
}

export interface DockerExecResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

export function dockerExec(
  sb: Sandbox,
  command: string,
  timeoutSeconds: number,
  env: Record<string, string>,
): Promise<DockerExecResult> {
  const name = ensureContainer(sb);
  const envFlags = Object.entries(env).flatMap(([k, v]) => ["-e", `${k}=${v}`]);
  const args = ["exec", ...envFlags, name, "/bin/sh", "-c", command];
  return new Promise((resolve) => {
    const child = spawn("docker", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutSeconds * 1000);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ exitCode: code, stdout, stderr, timedOut: signal === "SIGKILL" });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ exitCode: -1, stdout: "", stderr: err.message, timedOut: false });
    });
  });
}
