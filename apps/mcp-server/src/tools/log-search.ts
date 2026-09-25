import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { getProcessLogs, type ManagedProcess } from "../execution/process-manager.js";
import { runCommand } from "../execution/command-executor.js";

export const LogSearchInputSchema = z.object({
  sandbox_id: z.string(),
  service: z.string(),
  pattern: z.string(),
  kind: z.enum(["regex", "substring"]).default("substring"),
  limit: z.number().int().positive().default(50),
});

export type LogSearchInput = z.infer<typeof LogSearchInputSchema>;

interface Match {
  line: string;
  lineNumber: number;
  stream: "stdout" | "stderr";
}

export async function logSearch(input: LogSearchInput) {
  const sb = getSandbox(input.sandbox_id);
  const svc = sb.services.get(input.service);
  if (!svc) throw new Error(`service not found: ${input.service}`);
  const proc = svc as ManagedProcess;
  let stdout = "";
  let stderr = "";
  if (proc.child) {
    const logs = getProcessLogs(sb, proc.id, 10_000);
    stdout = logs.stdout;
    stderr = logs.stderr;
  } else if ((svc as { kind?: string }).kind === "docker") {
    const r = await runCommand(sb, {
      command: `docker logs --tail 10000 ${(svc as { container: string }).container}`,
    });
    stdout = r.stdout;
    stderr = r.stderr;
  } else if ((svc as { kind?: string }).kind === "compose") {
    const s = svc as { file: string; service: string };
    const r = await runCommand(sb, {
      command: `docker compose -f ${s.file} logs --tail 10000 ${s.service}`,
    });
    stdout = r.stdout;
    stderr = r.stderr;
  }

  const matcher: (line: string) => boolean =
    input.kind === "regex"
      ? ((): ((s: string) => boolean) => {
          const re = new RegExp(input.pattern);
          return (s) => re.test(s);
        })()
      : (s) => s.includes(input.pattern);

  const scan = (text: string, stream: "stdout" | "stderr"): Match[] => {
    const out: Match[] = [];
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]!;
      if (matcher(l)) out.push({ line: l, lineNumber: i + 1, stream });
      if (out.length >= input.limit) break;
    }
    return out;
  };

  const matches = [...scan(stdout, "stdout"), ...scan(stderr, "stderr")].slice(0, input.limit);
  return { service: input.service, matchCount: matches.length, matches };
}
