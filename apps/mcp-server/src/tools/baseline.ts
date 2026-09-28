import { z } from "zod";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getSandbox } from "../runtime/sandbox.js";

export const HISTORY_DIR = ".sandbox/history";
const KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._@-]{0,127}$/;

const CheckSchema = z.object({ name: z.string(), type: z.string(), status: z.string() }).passthrough();
const AcRowSchema = z.object({ id: z.string(), criterion: z.string().optional(), status: z.string() }).passthrough();
const ReportLikeSchema = z
  .object({
    status: z.string().optional(),
    checks: z.array(CheckSchema),
    ticket: z.object({ key: z.string() }).passthrough().optional(),
    ac_matrix: z.array(AcRowSchema).optional(),
  })
  .passthrough();
type ReportLike = z.infer<typeof ReportLikeSchema>;

function gitHead(workspace: string): string | undefined {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: workspace, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}

function gitBranch(workspace: string): string | undefined {
  try {
    // symbolic-ref works before the first commit and fails when detached.
    return execFileSync("git", ["symbolic-ref", "--short", "HEAD"], {
      cwd: workspace,
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}

/** "MM-2527" + "feat/MM-2527-rac" -> "MM-2527@feat-MM-2527-rac" (filename-safe, <= 128 chars). */
export function ticketKey(ticket: string, branch: string | undefined): string {
  const safe = (x: string) => x.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${safe(ticket)}@${safe(branch ?? "detached") || "detached"}`.slice(0, 128);
}

function historyFile(workspace: string, key: string): string {
  if (!KEY_RE.test(key)) throw new Error(`invalid baseline key "${key}"`);
  return path.join(workspace, HISTORY_DIR, `${key}.json`);
}

export const BaselineSaveInputSchema = z.object({
  sandbox_id: z.string(),
  report: ReportLikeSchema.describe("output of the report tool"),
  key: z
    .string()
    .optional()
    .describe("defaults to <ticket>@<branch> when the report has a ticket, else the workspace git HEAD sha"),
});
export type BaselineSaveInput = z.infer<typeof BaselineSaveInputSchema>;

export async function baselineSave(input: BaselineSaveInput) {
  const sb = getSandbox(input.sandbox_id);
  const ticket = input.report.ticket?.key;
  const key = input.key ?? (ticket ? ticketKey(ticket, gitBranch(sb.spec.workspace)) : gitHead(sb.spec.workspace));
  if (!key) throw new Error("no key given and the workspace is not a git repository");
  const file = historyFile(sb.spec.workspace, key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const doc = { key, saved_at: new Date().toISOString(), report: input.report };
  await fs.writeFile(file, JSON.stringify(doc, null, 2) + "\n");
  // `latest` pointer for "compare against the last saved run".
  await fs.writeFile(path.join(path.dirname(file), "latest.json"), JSON.stringify(doc, null, 2) + "\n");
  // Per-ticket pointer: compare against the last run for this ticket on any branch.
  if (ticket)
    await fs.writeFile(
      historyFile(sb.spec.workspace, ticketKey(ticket, "latest")),
      JSON.stringify(doc, null, 2) + "\n",
    );
  return { key, path: file };
}

export interface ReportDiff {
  regressions: Array<{ name: string; type: string; from: string; to: string }>;
  fixed: Array<{ name: string; type: string; from: string; to: string }>;
  changed: Array<{ name: string; type: string; from: string; to: string }>;
  added: Array<{ name: string; type: string; status: string }>;
  removed: Array<{ name: string; type: string; status: string }>;
  unchanged: number;
  status_change?: { from?: string; to?: string };
  /** Present when either report has an AC matrix. Keyed by AC id. */
  ac?: {
    regressions: Array<{ id: string; from: string; to: string }>;
    fixed: Array<{ id: string; from: string; to: string }>;
    changed: Array<{ id: string; from: string; to: string }>;
    added: Array<{ id: string; status: string }>;
    removed: Array<{ id: string; status: string }>;
    criterion_changed: string[];
    ticket_changed?: { from?: string; to?: string };
  };
}

function diffAc(base: ReportLike, head: ReportLike): ReportDiff["ac"] {
  if (!base.ac_matrix && !head.ac_matrix) return undefined;
  const b = new Map((base.ac_matrix ?? []).map((a) => [a.id, a]));
  const h = new Map((head.ac_matrix ?? []).map((a) => [a.id, a]));
  const out: NonNullable<ReportDiff["ac"]> = {
    regressions: [],
    fixed: [],
    changed: [],
    added: [],
    removed: [],
    criterion_changed: [],
  };
  for (const [id, ha] of h) {
    const ba = b.get(id);
    if (!ba) {
      out.added.push({ id, status: ha.status });
      continue;
    }
    if (ba.criterion !== undefined && ha.criterion !== undefined && ba.criterion !== ha.criterion) {
      out.criterion_changed.push(id);
    }
    if (ba.status === ha.status) continue;
    const entry = { id, from: ba.status, to: ha.status };
    if (ba.status === "passed") out.regressions.push(entry);
    else if (ha.status === "passed") out.fixed.push(entry);
    else out.changed.push(entry);
  }
  for (const [id, ba] of b) if (!h.has(id)) out.removed.push({ id, status: ba.status });
  if (base.ticket?.key !== head.ticket?.key) out.ticket_changed = { from: base.ticket?.key, to: head.ticket?.key };
  return out;
}

/** Pure comparison of two reports, keyed by (type, name). */
export function diffReports(base: ReportLike, head: ReportLike): ReportDiff {
  const k = (c: { name: string; type: string }) => `${c.type}\u0000${c.name}`;
  const b = new Map(base.checks.map((c) => [k(c), c]));
  const h = new Map(head.checks.map((c) => [k(c), c]));
  const out: ReportDiff = { regressions: [], fixed: [], changed: [], added: [], removed: [], unchanged: 0 };
  for (const [key, hc] of h) {
    const bc = b.get(key);
    if (!bc) {
      out.added.push({ name: hc.name, type: hc.type, status: hc.status });
      continue;
    }
    if (bc.status === hc.status) {
      out.unchanged++;
      continue;
    }
    const entry = { name: hc.name, type: hc.type, from: bc.status, to: hc.status };
    if (bc.status === "passed") out.regressions.push(entry);
    else if (hc.status === "passed") out.fixed.push(entry);
    else out.changed.push(entry);
  }
  for (const [key, bc] of b) if (!h.has(key)) out.removed.push({ name: bc.name, type: bc.type, status: bc.status });
  if (base.status !== head.status) out.status_change = { from: base.status, to: head.status };
  const ac = diffAc(base, head);
  if (ac) out.ac = ac;
  return out;
}

const ReportRefSchema = z.union([z.string().describe("baseline key, e.g. a git sha or 'latest'"), ReportLikeSchema]);

export const ReportDiffInputSchema = z.object({
  sandbox_id: z.string(),
  base: ReportRefSchema.describe(
    "report object, or a baseline key: git sha, 'latest', '<ticket>@<branch>', '<ticket>@latest'",
  ),
  head: ReportRefSchema,
});
export type ReportDiffInput = z.infer<typeof ReportDiffInputSchema>;

async function resolveRef(workspace: string, ref: string | ReportLike): Promise<ReportLike> {
  if (typeof ref !== "string") return ref;
  const raw = await fs.readFile(historyFile(workspace, ref), "utf8").catch(() => {
    throw new Error(`baseline not found: ${ref}`);
  });
  return ReportLikeSchema.parse(JSON.parse(raw).report);
}

export async function reportDiff(input: ReportDiffInput) {
  const sb = getSandbox(input.sandbox_id);
  const [base, head] = await Promise.all([
    resolveRef(sb.spec.workspace, input.base),
    resolveRef(sb.spec.workspace, input.head),
  ]);
  const d = diffReports(base, head);
  return { ...d, has_regressions: d.regressions.length > 0 || (d.ac?.regressions.length ?? 0) > 0 };
}
