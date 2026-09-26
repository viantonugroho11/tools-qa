#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { parse } from "yaml";
import {
  loadConfig,
  sandboxCreate,
  sandboxDestroy,
  commandRun,
  testRun,
  httpRequest,
  assertTool,
  report,
  projectDetect,
  serviceStart,
  serviceStop,
  programRun,
  programStop,
} from "@ai-self-test/mcp-server";

interface Contract {
  name: string;
  workspace?: string;
  objective?: string[];
  invariants?: string[];
  test_levels?: string[];
  steps?: Array<{
    kind: "command" | "test" | "http" | "assert" | "service_start" | "service_stop" | "program_start" | "program_stop";
    [k: string]: unknown;
  }>;
}

async function usage(): Promise<never> {
  process.stderr.write(
    [
      "ai-self-test — self-test toolkit CLI",
      "",
      "Usage:",
      "  ai-self-test run <contract.yaml>       Execute a self-test contract",
      "  ai-self-test detect [<workspace>]      Run project_detect and print the JSON",
      "  ai-self-test doctor                    Check host prerequisites (node, docker, playwright)",
      "  ai-self-test version                   Print CLI version",
      "",
      "Env vars: AI_SELF_TEST_RUNTIME, AI_SELF_TEST_TIMEOUT,",
      "          AI_SELF_TEST_NETWORK_MODE, AI_SELF_TEST_ALLOW_HOSTS, AI_SELF_TEST_ARTIFACTS_DIR",
      "",
    ].join("\n"),
  );
  process.exit(2);
}

async function runContract(file: string): Promise<number> {
  const abs = path.resolve(file);
  const raw = await fs.readFile(abs, "utf8");
  const contract = parse(raw) as Contract;
  const contractDir = path.dirname(abs);
  const workspace = contract.workspace
    ? path.isAbsolute(contract.workspace)
      ? contract.workspace
      : path.resolve(contractDir, contract.workspace)
    : contractDir;
  const cfg = loadConfig();
  const sb = await sandboxCreate({ workspace }, cfg);
  const results: unknown[] = [];
  const evidence: unknown[] = [];
  const startedProcs: string[] = [];
  const startedServices: string[] = [];
  try {
    for (const step of contract.steps ?? []) {
      switch (step.kind) {
        case "command": {
          const r = await commandRun({
            sandbox_id: sb.sandbox_id,
            command: step.command as string,
            timeout_seconds: step.timeout_seconds as number | undefined,
          });
          evidence.push({ kind: "command", data: r, timestamp: new Date().toISOString() });
          break;
        }
        case "test": {
          const r = await testRun({
            sandbox_id: sb.sandbox_id,
            type: (step.type as "unit" | "integration" | "api" | "e2e" | "custom") ?? "custom",
            command: step.command as string,
            timeout_seconds: step.timeout_seconds as number | undefined,
            name: step.name as string | undefined,
          });
          results.push(r);
          break;
        }
        case "http": {
          const r = await httpRequest({
            sandbox_id: sb.sandbox_id,
            method: (step.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS") ?? "GET",
            url: step.url as string,
            body: step.body as Record<string, unknown> | string | undefined,
            headers: step.headers as Record<string, string> | undefined,
          });
          evidence.push({ kind: "http", data: r, timestamp: new Date().toISOString() });
          if (step.expect_status !== undefined) {
            const a = assertTool({
              kind: "http_status",
              actual: (r as { status?: number }).status,
              expected: step.expect_status,
            });
            evidence.push({ kind: "assert", data: a, timestamp: new Date().toISOString() });
          }
          break;
        }
        case "assert": {
          const a = assertTool({
            kind:
              (step.assert_kind as
                | "equals"
                | "contains"
                | "http_status"
                | "json_path"
                | "matches"
                | "stdout_contains"
                | "stdout_not_contains"
                | "exit_code"
                | "json_schema"
                | "not_equals") ?? "equals",
            actual: step.actual,
            expected: step.expected,
            path: step.path as string | undefined,
            schema: step.schema,
          });
          evidence.push({ kind: "assert", data: a, timestamp: new Date().toISOString() });
          break;
        }
        case "service_start": {
          await serviceStart({
            sandbox_id: sb.sandbox_id,
            name: step.name as string,
            kind: (step.type as "compose" | "docker" | "process") ?? "process",
            command: step.command as string | undefined,
            image: step.image as string | undefined,
            composeFile: step.compose_file as string | undefined,
            composeService: step.compose_service as string | undefined,
          });
          startedServices.push(step.name as string);
          break;
        }
        case "service_stop": {
          await serviceStop({ sandbox_id: sb.sandbox_id, name: step.name as string });
          break;
        }
        case "program_start": {
          const p = await programRun({
            sandbox_id: sb.sandbox_id,
            command: step.command as string,
            port: step.port as number | undefined,
            healthcheck: step.healthcheck as string | undefined,
            timeout_seconds: step.timeout_seconds as number | undefined,
          });
          startedProcs.push(p.process_id);
          break;
        }
        case "program_stop": {
          await programStop({ sandbox_id: sb.sandbox_id, process_id: step.process_id as string });
          break;
        }
        default:
          process.stderr.write(`unknown step kind: ${step.kind}\n`);
      }
    }
  } finally {
    for (const pid of startedProcs) {
      await programStop({ sandbox_id: sb.sandbox_id, process_id: pid }).catch(() => undefined);
    }
    for (const svc of startedServices) {
      await serviceStop({ sandbox_id: sb.sandbox_id, name: svc }).catch(() => undefined);
    }
  }
  const finalReport = report({ results: results as never, evidence: evidence as never });
  process.stdout.write(JSON.stringify(finalReport, null, 2) + "\n");
  await sandboxDestroy({ sandbox_id: sb.sandbox_id });
  return finalReport.status === "passed" ? 0 : finalReport.status === "partially_verified" ? 0 : 1;
}

async function detect(workspace?: string): Promise<number> {
  const ws = path.resolve(workspace ?? process.cwd());
  const info = await projectDetect({ workspace: ws });
  process.stdout.write(JSON.stringify(info, null, 2) + "\n");
  return 0;
}

async function doctor(): Promise<number> {
  const cfg = loadConfig();
  const out: Record<string, string> = {
    node: process.version,
    runtime: cfg.defaultRuntime,
    network: cfg.network.mode,
    timeout: String(cfg.defaultTimeoutSeconds),
  };
  process.stdout.write(JSON.stringify(out, null, 2) + "\n");
  return 0;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case "run": {
      if (!args[0]) return usage();
      const code = await runContract(args[0]);
      process.exit(code);
      break;
    }
    case "detect":
      process.exit(await detect(args[0]));
      break;
    case "doctor":
      process.exit(await doctor());
      break;
    case "version":
      process.stdout.write("0.2.1\n");
      process.exit(0);
      break;
    default:
      return usage();
  }
}

main().catch((err) => {
  process.stderr.write(`ai-self-test: ${err instanceof Error ? err.message : err}\n`);
  process.exit(1);
});
