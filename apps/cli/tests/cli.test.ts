import { describe, it, expect } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { parseFlags } from "../src/flags.js";
import { formatSummary, toJUnit, type CliReport } from "../src/format.js";
import { configTarget, installConfig, mergeConfig, serverEntry } from "../src/install-config.js";

const run = promisify(execFile);
const cliRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(cliRoot, "../..");
const cliJs = path.join(cliRoot, "dist/index.js");

const sample: CliReport = {
  status: "failed",
  contract: "orders",
  summary: { total: 3, passed: 1, failed: 1, not_run: 1, blocked: 0, unknown: 0, flaky: 0 },
  checks: [
    { id: "a", name: "create <order>", type: "api", status: "passed", durationMs: 12 },
    { id: "b", name: "reject", type: "api", status: "failed" },
    { id: "c", name: "e2e declared", type: "e2e", status: "not_run" },
  ],
  failures: [{ id: "b", name: "reject", failures: [{ message: 'expected 400 got 201 & "oops"' }] }],
};

describe("flags", () => {
  it("parses positionals, value flags and booleans", () => {
    expect(parseFlags(["run", "c.yaml", "--out", "r.json", "--quiet", "--junit=j.xml"])).toEqual({
      _: ["run", "c.yaml"],
      out: "r.json",
      quiet: true,
      junit: "j.xml",
    });
  });
});

describe("formatting", () => {
  it("renders a human summary with failure details", () => {
    const s = formatSummary(sample);
    expect(s).toContain("orders → FAILED");
    expect(s).toContain("✘ [api] reject");
    expect(s).toContain("expected 400 got 201");
  });
  it("renders escaped JUnit with failures and skips", () => {
    const x = toJUnit(sample);
    expect(x).toContain('tests="3" failures="1" errors="0" skipped="1"');
    expect(x).toContain('name="create &lt;order&gt;" time="0.012"/>');
    expect(x).toContain('<failure message="failed">expected 400 got 201 &amp; &quot;oops&quot;</failure>');
    expect(x).toContain('<skipped message="not_run"/>');
  });
});

describe("install-config", () => {
  it("knows each client's config location and shape", () => {
    expect(configTarget("cursor", "/p", "/h").file).toBe("/h/.cursor/mcp.json");
    expect(configTarget("claude", "/p", "/h", "darwin").file).toBe(
      "/h/Library/Application Support/Claude/claude_desktop_config.json",
    );
    expect(configTarget("claude", "/p", "/h", "linux").file).toBe("/h/.config/Claude/claude_desktop_config.json");
    expect(configTarget("claude-code", "/p", "/h").file).toBe("/p/.mcp.json");
    expect(configTarget("vscode", "/p", "/h")).toMatchObject({
      file: "/p/.vscode/mcp.json",
      key: "servers",
      extra: { type: "stdio" },
    });
  });

  it("merges without clobbering other servers", () => {
    const merged = mergeConfig(
      { mcpServers: { other: { command: "x" } }, theme: "dark" },
      configTarget("cursor"),
      "ai-self-test",
      {
        command: "node",
        args: ["/s.js"],
      },
    );
    expect(merged).toEqual({
      theme: "dark",
      mcpServers: { other: { command: "x" }, "ai-self-test": { command: "node", args: ["/s.js"] } },
    });
  });

  it("docker entry mounts the workspace at the same path and shares the docker socket", () => {
    const e = serverEntry({ serverJs: "/unused", docker: true, workspace: "/Users/me/proj" });
    expect(e.command).toBe("docker");
    expect(e.args).toContain("/Users/me/proj:/Users/me/proj");
    expect(e.args).toContain("/var/run/docker.sock:/var/run/docker.sock");
    expect(e.args).toContain("AI_SELF_TEST_CACHE_DIR=/Users/me/proj/.sandbox/cache");
    expect(e.args[e.args.length - 1]).toBe("ai-self-test-mcp:latest");
  });

  it("writes the file, backs up the previous one, and is idempotent", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aist-cfg-"));
    const file = path.join(dir, "mcp.json");
    await fs.writeFile(file, JSON.stringify({ mcpServers: { keep: { command: "k" } } }));
    const entry = { command: "node", args: ["/srv.js"] };
    const first = await installConfig("cursor", entry, { file });
    expect(first.changed).toBe(true);
    expect(first.backup).toBeDefined();
    expect(JSON.parse(await fs.readFile(first.backup!, "utf8"))).toEqual({ mcpServers: { keep: { command: "k" } } });
    const written = JSON.parse(await fs.readFile(file, "utf8"));
    expect(Object.keys(written.mcpServers)).toEqual(["keep", "ai-self-test"]);
    const second = await installConfig("cursor", entry, { file });
    expect(second.changed).toBe(false);
  });

  it("refuses to overwrite a non-JSON config", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aist-cfg-"));
    const file = path.join(dir, "mcp.json");
    await fs.writeFile(file, "{ not json");
    await expect(installConfig("cursor", { command: "node", args: [] }, { file })).rejects.toThrow(/not valid JSON/);
  });
});

describe("cli binary", () => {
  it("run: exit 0 + passed on the v2 example, exit 1 on the negative contract, 2 on invalid contracts", async () => {
    const ok = await run("node", [
      cliJs,
      "run",
      path.join(repoRoot, "examples/contracts/orders-api-v2.yaml"),
      "--quiet",
    ]);
    expect(JSON.parse(ok.stdout).status).toBe("passed");

    const neg = await run("node", [
      cliJs,
      "run",
      path.join(repoRoot, "examples/contracts/negative/orders-wrong-expectation.yaml"),
      "--quiet",
    ]).catch((e: { code: number; stdout: string }) => e);
    expect((neg as { code: number }).code).toBe(1);
    expect(JSON.parse((neg as { stdout: string }).stdout).status).toBe("failed");

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "aist-bad-"));
    await fs.writeFile(path.join(dir, "bad.yaml"), "name: x\nsteps:\n  - kind: nope\n");
    const bad = await run("node", [cliJs, "run", path.join(dir, "bad.yaml")]).catch(
      (e: { code: number; stderr: string }) => e,
    );
    expect((bad as { code: number }).code).toBe(2);
    expect((bad as { stderr: string }).stderr).toMatch(/invalid contract/);
  }, 90_000);

  it("version and mcp-config", async () => {
    expect((await run("node", [cliJs, "version"])).stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
    const cfg = JSON.parse((await run("node", [cliJs, "mcp-config"])).stdout);
    expect(cfg.mcpServers["ai-self-test"].args[0]).toMatch(/mcp-server[/\\]dist[/\\]server\.js$/);
  });
});
