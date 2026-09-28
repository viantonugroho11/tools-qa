import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { findSandbox } from "../runtime/sandbox.js";
import { shq } from "../security/shell-quote.js";
import { projectDetect } from "./project-detect.js";

const run = promisify(execFile);

export const ScopeFromChangesInputSchema = z.object({
  sandbox_id: z.string().optional(),
  workspace: z.string().optional().describe("absolute path; used when sandbox_id is not given"),
  base_ref: z.string().optional().describe("diff against merge-base(base_ref, HEAD); default origin/main, then main"),
  keywords: z
    .array(z.string())
    .default([])
    .describe("words from the ticket summary/epic (e.g. 'segmentation', 'rac') used to find related tests"),
  ticket_key: z.string().optional().describe("test files whose path contains the key (mm-2527-*.spec.ts) are included"),
});

export type ScopeFromChangesInput = z.input<typeof ScopeFromChangesInputSchema>;

export type Framework = "vitest" | "jest" | "playwright" | "gotest" | "pytest" | "node";
export type Reason = "changed" | "co-located" | "same feature" | "ticket key in path" | "keyword in path";

export interface ChangedFile {
  path: string;
  status: string;
}

export interface SuggestedTest {
  path: string;
  reasons: Reason[];
  framework: Framework;
}

const TEST_RE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(_test\.go$)|(^test_.*\.py$)|(_test\.py$)/;
const SKIP = /^(node_modules|dist|\.git|coverage|\.next|\.turbo|target|build|\.venv|\.sandbox)$/;
// Path segments that group code rather than name a feature.
const CONTAINERS = new Set([
  "src",
  "app",
  "lib",
  "features",
  "modules",
  "pages",
  "components",
  "views",
  "internal",
  "pkg",
  "cmd",
  "tests",
  "test",
  "__tests__",
  "e2e",
  "spec",
]);
const PACKAGE_ROOTS = new Set(["apps", "packages", "services", "libs"]);
const UI_RE = /\.(tsx|jsx|vue|svelte|css|scss|less|html)$|(^|\/)(components|pages|views|app)\//;

export function featureOf(file: string): string | null {
  const parts = file.split("/");
  const dirs = parts.slice(0, -1);
  let i = 0;
  if (PACKAGE_ROOTS.has(dirs[0] ?? "")) i = 2;
  while (i < dirs.length && CONTAINERS.has(dirs[i]!)) i++;
  if (i < dirs.length) return dirs[i]!;
  return null;
}

function stem(file: string): string {
  return path
    .basename(file)
    .replace(/(\.(test|spec))?\.[^.]+$/, "")
    .replace(/_test$/, "")
    .replace(/^test_/, "");
}

function frameworkOf(file: string, detected: { vitest: boolean; jest: boolean; playwright: boolean }): Framework {
  if (file.endsWith(".go")) return "gotest";
  if (file.endsWith(".py")) return "pytest";
  if (detected.playwright && /(^|\/)(e2e|playwright)(\/|[-_.])/.test(file)) return "playwright";
  if (detected.vitest) return "vitest";
  if (detected.jest) return "jest";
  if (detected.playwright && file.endsWith(".spec.ts")) return "playwright";
  return "node";
}

/** Pure matching step: which test files relate to the changed files / ticket. */
export function matchTests(
  changed: string[],
  tests: string[],
  opts: { keywords?: string[]; ticketKey?: string },
): Map<string, Reason[]> {
  const out = new Map<string, Reason[]>();
  const add = (t: string, r: Reason) => {
    const list = out.get(t) ?? [];
    if (!list.includes(r)) list.push(r);
    out.set(t, list);
  };
  const changedSrc = changed.filter((c) => !TEST_RE.test(path.basename(c)));
  const features = new Set(changedSrc.map(featureOf).filter((f): f is string => !!f));
  const keywords = (opts.keywords ?? []).map((k) => k.toLowerCase()).filter((k) => k.length >= 3);
  const key = opts.ticketKey?.toLowerCase();

  for (const t of tests) {
    const lower = t.toLowerCase();
    const tDir = path.dirname(t).replace(/\/(__tests__|tests?)$/, "");
    if (changed.includes(t)) add(t, "changed");
    for (const c of changedSrc) {
      if (path.dirname(c) === tDir && stem(c) === stem(t)) add(t, "co-located");
    }
    if (t.split("/").some((seg) => features.has(seg))) add(t, "same feature");
    if (key && lower.includes(key)) add(t, "ticket key in path");
    if (keywords.some((k) => lower.includes(k))) add(t, "keyword in path");
  }
  return out;
}

async function walk(root: string, dir: string, out: string[]): Promise<void> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (SKIP.test(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) await walk(root, p, out);
    else if (TEST_RE.test(e.name)) out.push(path.relative(root, p).split(path.sep).join("/"));
  }
}

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await run("git", args, { cwd, timeout: 15_000, maxBuffer: 8 << 20 });
  return stdout;
}

async function resolveBase(cwd: string, baseRef?: string): Promise<string | null> {
  for (const ref of baseRef ? [baseRef] : ["origin/main", "main", "origin/master", "master"]) {
    try {
      const sha = (await git(cwd, ["merge-base", ref, "HEAD"])).trim();
      if (sha) return ref;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

const COMMANDS: Record<Framework, { cmd: string; level: "unit" | "e2e"; parser?: string }> = {
  vitest: { cmd: "pnpm vitest run", level: "unit", parser: "vitest" },
  jest: { cmd: "pnpm jest", level: "unit", parser: "jest" },
  playwright: { cmd: "pnpm playwright test", level: "e2e", parser: "playwright" },
  gotest: { cmd: "go test", level: "unit", parser: "gotest" },
  pytest: { cmd: "pytest", level: "unit" },
  node: { cmd: "node --test", level: "unit", parser: "tap" },
};

export async function scopeFromChanges(raw: ScopeFromChangesInput) {
  const input = ScopeFromChangesInputSchema.parse(raw);
  const ws = input.sandbox_id ? findSandbox(input.sandbox_id)?.spec.workspace : input.workspace;
  if (!ws) throw new Error("scope_from_changes needs sandbox_id or workspace");
  const cwd = path.resolve(ws);

  const base = await resolveBase(cwd, input.base_ref);
  const notes: string[] = [];
  const changed = new Map<string, string>();
  const nameStatus = async (args: string[]) => {
    for (const line of (await git(cwd, args)).split("\n")) {
      const [status, ...rest] = line.split("\t");
      if (!status || rest.length === 0) continue;
      changed.set(rest[rest.length - 1]!, status[0]!);
    }
  };
  if (base) {
    const mb = (await git(cwd, ["merge-base", base, "HEAD"])).trim();
    await nameStatus(["diff", "--name-status", mb]);
  } else {
    notes.push("no base branch found; only uncommitted changes are in scope");
    await nameStatus(["diff", "--name-status", "HEAD"]).catch(() => undefined);
  }
  for (const f of (await git(cwd, ["ls-files", "--others", "--exclude-standard"])).split("\n")) {
    if (f) changed.set(f, "A");
  }

  const tests: string[] = [];
  await walk(cwd, cwd, tests);
  const detected = (await projectDetect({ workspace: cwd })).testing;
  const matches = matchTests([...changed.keys()], tests, { keywords: input.keywords, ticketKey: input.ticket_key });
  // Deleted tests cannot run.
  for (const [p, s] of changed) if (s === "D") matches.delete(p);

  const suggested: SuggestedTest[] = [...matches.entries()]
    .map(([p, reasons]) => ({ path: p, reasons, framework: frameworkOf(p, detected) }))
    .sort((a, b) => a.path.localeCompare(b.path));

  const byFw = new Map<Framework, string[]>();
  for (const t of suggested) byFw.set(t.framework, [...(byFw.get(t.framework) ?? []), t.path]);
  const suggested_commands = [...byFw.entries()].map(([fw, paths]) => {
    const spec = COMMANDS[fw];
    const args =
      fw === "gotest"
        ? [...new Set(paths.map((p) => `./${path.dirname(p)}`))].map(shq).join(" ")
        : paths.map(shq).join(" ");
    return { level: spec.level, framework: fw, command: `${spec.cmd} ${args}`, parser: spec.parser };
  });

  const changedFiles: ChangedFile[] = [...changed.entries()]
    .map(([p, status]) => ({ path: p, status }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const features = [
    ...new Set(
      changedFiles
        .filter((c) => !TEST_RE.test(path.basename(c.path)))
        .map((c) => featureOf(c.path))
        .filter((f): f is string => !!f),
    ),
  ];
  if (changedFiles.length > 0 && suggested.length === 0) notes.push("changed files have no related tests");

  return {
    base,
    changed_files: changedFiles,
    features,
    suggested_tests: suggested,
    suggested_commands,
    ui_touched: changedFiles.some((c) => UI_RE.test(c.path)),
    notes,
  };
}
