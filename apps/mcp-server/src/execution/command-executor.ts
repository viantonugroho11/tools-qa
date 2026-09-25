import { spawn } from "node:child_process";
import type { Sandbox } from "../runtime/sandbox.js";
import { checkCommand } from "../security/command-policy.js";
import { redactSecrets } from "../security/secret-redactor.js";
import { audit } from "./audit-log.js";

export interface RunResult {
  status: "passed" | "failed" | "timeout";
  exitCode: number | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export interface RunOptions {
  command: string;
  timeoutSeconds?: number;
  env?: Record<string, string>;
  cwd?: string;
}

export async function runCommand(sb: Sandbox, opts: RunOptions): Promise<RunResult> {
  const policy = checkCommand(opts.command);
  if (!policy.allowed) {
    return {
      status: "failed",
      exitCode: -1,
      stdout: "",
      stderr: `command policy denied: ${policy.reason}`,
      durationMs: 0,
      timedOut: false,
    };
  }
  const timeoutSec = opts.timeoutSeconds ?? sb.spec.limits.timeoutSeconds;
  const cwd = opts.cwd ?? sb.spec.workspace;

  return new Promise<RunResult>((resolve) => {
    const started = Date.now();
    const env = {
      ...process.env,
      ...(opts.env ?? {}),
      AI_SELF_TEST_SANDBOX: sb.id,
      NODE_ENV: process.env.NODE_ENV ?? "test",
    };
    const child = spawn("/bin/sh", ["-c", opts.command], {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, timeoutSec * 1000);
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      const timedOut = signal === "SIGKILL";
      const durationMs = Date.now() - started;
      const redactedOut = redactSecrets(truncate(stdout));
      const redactedErr = redactSecrets(truncate(stderr));
      const status = timedOut ? "timeout" : code === 0 ? "passed" : "failed";
      audit(sb, {
        kind: "command_run",
        command: opts.command,
        status,
        exitCode: code,
        durationMs,
        redactionHits: { ...redactedOut.hits, ...redactedErr.hits },
      });
      resolve({
        status,
        exitCode: code,
        stdout: redactedOut.output,
        stderr: redactedErr.output,
        durationMs,
        timedOut,
      });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({
        status: "failed",
        exitCode: -1,
        stdout: "",
        stderr: err.message,
        durationMs: Date.now() - started,
        timedOut: false,
      });
    });
  });
}

function truncate(s: string, max = 200_000): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + `\n...[truncated ${s.length - max} bytes]`;
}
