import { describe, it, expect, afterAll, beforeAll } from "vitest";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../src/config/config.js";
import { sandboxCreate } from "../../src/tools/sandbox-create.js";
import { sandboxDestroy } from "../../src/tools/sandbox-destroy.js";
import { testDiscover } from "../../src/tools/test-discover.js";
import { fileAssert } from "../../src/tools/file-assert.js";
import { commandRun } from "../../src/tools/command-run.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
const sampleDir = path.join(repoRoot, "examples/node-service");
const cfg = loadConfig();

let sandboxId: string;

beforeAll(async () => {
  const sb = await sandboxCreate({ workspace: sampleDir }, cfg);
  sandboxId = sb.sandbox_id;
});

afterAll(async () => {
  if (sandboxId) await sandboxDestroy({ sandbox_id: sandboxId });
});

describe("test_discover", () => {
  it("finds node test file in the sample", async () => {
    const r = await testDiscover({ sandbox_id: sandboxId, framework: "node" });
    expect(r.framework).toBe("node");
    expect(r.fileCount).toBeGreaterThanOrEqual(1);
    expect(r.testFiles.some((f) => f.endsWith("orders.test.js"))).toBe(true);
  });
});

describe("file_assert", () => {
  it("passes on existing file", async () => {
    const r = await fileAssert({ sandbox_id: sandboxId, path: "package.json", kind: "exists" });
    expect(r.passed).toBe(true);
  });
  it("fails on missing file", async () => {
    const r = await fileAssert({ sandbox_id: sandboxId, path: "no-such-file.txt", kind: "exists" });
    expect(r.passed).toBe(false);
  });
  it("contains works on package.json name", async () => {
    const r = await fileAssert({
      sandbox_id: sandboxId,
      path: "package.json",
      kind: "contains",
      expected: "example-node-service",
    });
    expect(r.passed).toBe(true);
  });
});

describe("secret redaction in command output", () => {
  it("redacts an AWS key printed by a test command", async () => {
    const r = await commandRun({
      sandbox_id: sandboxId,
      command: "echo secret=AKIAABCDEFGHIJKLMNOP",
    });
    expect(r.stdout).toContain("[REDACTED:aws_access_key]");
  });
});

describe("audit log", () => {
  it("writes an audit entry per command", async () => {
    await commandRun({ sandbox_id: sandboxId, command: "echo audit-check" });
    const audit = path.join(sampleDir, ".sandbox/artifacts", sandboxId, "audit.log");
    const raw = await fs.readFile(audit, "utf8");
    expect(raw.split("\n").filter(Boolean).length).toBeGreaterThan(0);
    const last = raw.trim().split("\n").pop()!;
    const entry = JSON.parse(last);
    expect(entry.kind).toBe("command_run");
    expect(entry.sandbox_id).toBe(sandboxId);
  });
});
