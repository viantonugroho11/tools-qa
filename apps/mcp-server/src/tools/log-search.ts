import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { readServiceLogs } from "./service-start.js";

export const LogSearchInputSchema = z
  .object({
    sandbox_id: z.string(),
    service: z.string(),
    pattern: z.string().optional(),
    kind: z.enum(["regex", "substring"]).default("substring"),
    request_id: z.string().optional().describe("Restrict to lines containing this request id"),
    limit: z.number().int().positive().default(50),
  })
  .refine((v) => v.pattern !== undefined || v.request_id !== undefined, {
    message: "pattern or request_id is required",
  });

export type LogSearchInput = z.input<typeof LogSearchInputSchema>;

export interface LogMatch {
  line: string;
  lineNumber: number;
  stream: "stdout" | "stderr";
}

export function searchText(
  text: string,
  stream: "stdout" | "stderr",
  matcher: (line: string) => boolean,
  limit: number,
): LogMatch[] {
  const out: LogMatch[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length && out.length < limit; i++) {
    const l = lines[i]!;
    if (matcher(l)) out.push({ line: l, lineNumber: i + 1, stream });
  }
  return out;
}

export async function logSearch(raw: LogSearchInput) {
  const input = LogSearchInputSchema.parse(raw);
  const sb = getSandbox(input.sandbox_id);
  const { stdout, stderr } = await readServiceLogs(sb, input.service, 10_000);

  let patternMatch: (s: string) => boolean = () => true;
  if (input.pattern !== undefined) {
    if (input.kind === "regex") {
      const re = new RegExp(input.pattern);
      patternMatch = (s) => re.test(s);
    } else {
      const p = input.pattern;
      patternMatch = (s) => s.includes(p);
    }
  }
  const rid = input.request_id;
  const matcher = (s: string) => patternMatch(s) && (rid === undefined || s.includes(rid));

  const matches = [
    ...searchText(stdout, "stdout", matcher, input.limit),
    ...searchText(stderr, "stderr", matcher, input.limit),
  ].slice(0, input.limit);
  return { service: input.service, request_id: rid, matchCount: matches.length, matches };
}
