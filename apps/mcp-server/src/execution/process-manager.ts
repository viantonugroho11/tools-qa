import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { fetch } from "undici";
import type { Sandbox } from "../runtime/sandbox.js";
import { checkCommand } from "../security/command-policy.js";

export interface ManagedProcess {
  id: string;
  command: string;
  pid: number | undefined;
  port?: number;
  healthcheck?: string;
  stdout: string;
  stderr: string;
  status: "starting" | "running" | "exited" | "killed";
  exitCode?: number | null;
  child: ChildProcess;
  startedAt: number;
}

export interface StartOptions {
  command: string;
  port?: number;
  healthcheck?: string;
  env?: Record<string, string>;
  cwd?: string;
  timeoutSeconds?: number;
}

export async function startProcess(sb: Sandbox, opts: StartOptions): Promise<ManagedProcess> {
  const policy = checkCommand(opts.command);
  if (!policy.allowed) throw new Error(`command policy denied: ${policy.reason}`);
  const id = `proc_${randomBytes(4).toString("hex")}`;
  const child = spawn("/bin/sh", ["-c", opts.command], {
    cwd: opts.cwd ?? sb.spec.workspace,
    env: { ...process.env, ...(opts.env ?? {}), AI_SELF_TEST_SANDBOX: sb.id },
    stdio: ["ignore", "pipe", "pipe"],
    detached: false,
  });
  const proc: ManagedProcess = {
    id,
    command: opts.command,
    pid: child.pid,
    port: opts.port,
    healthcheck: opts.healthcheck,
    stdout: "",
    stderr: "",
    status: "starting",
    child,
    startedAt: Date.now(),
  };
  child.stdout?.on("data", (d) => (proc.stdout += d.toString()));
  child.stderr?.on("data", (d) => (proc.stderr += d.toString()));
  child.on("exit", (code) => {
    proc.status = proc.status === "killed" ? "killed" : "exited";
    proc.exitCode = code;
  });
  sb.processes.set(id, proc);

  if (opts.healthcheck) {
    const ok = await waitHealthy(opts.healthcheck, opts.timeoutSeconds ?? 60);
    if (!ok) {
      throw new Error(`process ${id} failed healthcheck: ${opts.healthcheck}\nstderr: ${proc.stderr.slice(-1000)}`);
    }
  } else {
    await delay(300);
  }
  proc.status = proc.child.exitCode === null ? "running" : "exited";
  return proc;
}

export async function stopProcess(sb: Sandbox, id: string, forceMs = 5000): Promise<void> {
  const proc = sb.processes.get(id) as ManagedProcess | undefined;
  if (!proc) return;
  if (proc.status !== "running" && proc.status !== "starting") return;
  proc.status = "killed";
  proc.child.kill("SIGTERM");
  const start = Date.now();
  while (proc.child.exitCode === null && Date.now() - start < forceMs) {
    await delay(100);
  }
  if (proc.child.exitCode === null) proc.child.kill("SIGKILL");
}

async function waitHealthy(url: string, timeoutSec: number): Promise<boolean> {
  const deadline = Date.now() + timeoutSec * 1000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url, { method: "GET" });
      if (r.status >= 200 && r.status < 500) return true;
    } catch {
      /* not up yet */
    }
    await delay(500);
  }
  return false;
}

export function getProcessLogs(
  sb: Sandbox,
  id: string,
  tail?: number,
): { stdout: string; stderr: string; status: string } {
  const proc = sb.processes.get(id) as ManagedProcess | undefined;
  if (!proc) throw new Error(`process not found: ${id}`);
  const tailLines = (s: string, n: number) => s.split("\n").slice(-n).join("\n");
  const n = tail ?? 200;
  return { stdout: tailLines(proc.stdout, n), stderr: tailLines(proc.stderr, n), status: proc.status };
}
