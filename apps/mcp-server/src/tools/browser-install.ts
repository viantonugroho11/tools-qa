import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { runCommand } from "../execution/command-executor.js";

export const BrowserInstallInputSchema = z.object({
  sandbox_id: z.string(),
  browsers: z.array(z.enum(["chromium", "firefox", "webkit"])).default(["chromium"]),
  with_deps: z.boolean().default(false),
  timeout_seconds: z.number().int().positive().default(300),
});

export type BrowserInstallInput = z.infer<typeof BrowserInstallInputSchema>;

export async function browserInstall(input: BrowserInstallInput) {
  const sb = getSandbox(input.sandbox_id);
  const withDeps = input.with_deps ? "--with-deps" : "";
  const targets = input.browsers.join(" ");
  const cmd = `npx --yes playwright install ${withDeps} ${targets}`.trim();
  const r = await runCommand(sb, { command: cmd, timeoutSeconds: input.timeout_seconds });
  return {
    status: r.status,
    browsers: input.browsers,
    exit_code: r.exitCode,
    stdout_tail: r.stdout.split("\n").slice(-20).join("\n"),
    stderr_tail: r.stderr.split("\n").slice(-20).join("\n"),
    duration_ms: r.durationMs,
  };
}
