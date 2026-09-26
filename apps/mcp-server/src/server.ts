#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, type Tool } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "./zod-to-json-schema.js";
import { loadConfig } from "./config/config.js";

import { projectDetect, ProjectDetectInputSchema } from "./tools/project-detect.js";
import { sandboxCreate, SandboxCreateInputSchema } from "./tools/sandbox-create.js";
import { sandboxDestroy, SandboxDestroyInputSchema } from "./tools/sandbox-destroy.js";
import { commandRun, CommandRunInputSchema } from "./tools/command-run.js";
import { programRun, programStop, ProgramRunInputSchema, ProgramStopInputSchema } from "./tools/program-run.js";
import { testRun, TestRunInputSchema } from "./tools/test-run.js";
import {
  serviceStart,
  serviceStop,
  serviceLogs,
  ServiceStartInputSchema,
  ServiceStopInputSchema,
  ServiceLogsInputSchema,
} from "./tools/service-start.js";
import { httpRequest, HttpRequestInputSchema } from "./tools/http-request.js";
import { browserRun, BrowserRunInputSchema } from "./tools/browser-run.js";
import { assertTool, AssertToolInputSchema } from "./tools/assert.js";
import { report, ReportInputSchema } from "./tools/report.js";
import { testDiscover, TestDiscoverInputSchema } from "./tools/test-discover.js";
import { fileAssert, FileAssertInputSchema } from "./tools/file-assert.js";
import { logSearch, LogSearchInputSchema } from "./tools/log-search.js";
import { dbQuery, DbQueryInputSchema } from "./tools/db-query.js";
import { coverageReport, CoverageReportInputSchema } from "./tools/coverage-report.js";
import { browserInstall, BrowserInstallInputSchema } from "./tools/browser-install.js";
import { semanticEvaluate, SemanticEvaluateInputSchema } from "./tools/semantic-evaluate.js";
import { kafkaProduce, kafkaConsume, KafkaProduceInputSchema, KafkaConsumeInputSchema } from "./tools/kafka.js";

const cfg = loadConfig();

interface ToolDef<S extends z.ZodTypeAny> {
  name: string;
  description: string;
  schema: S;
  handler: (input: z.infer<S>) => unknown | Promise<unknown>;
}

const tools: ToolDef<z.ZodTypeAny>[] = [
  {
    name: "project_detect",
    description: "Detect project languages, test frameworks, infra (Docker/Compose), and available scripts.",
    schema: ProjectDetectInputSchema,
    handler: projectDetect,
  },
  {
    name: "sandbox_create",
    description: "Create an isolated sandbox with resource limits and network policy.",
    schema: SandboxCreateInputSchema,
    handler: (i) => sandboxCreate(i, cfg),
  },
  {
    name: "sandbox_destroy",
    description: "Destroy a sandbox and kill all its managed processes/services.",
    schema: SandboxDestroyInputSchema,
    handler: sandboxDestroy,
  },
  {
    name: "command_run",
    description: "Run a shell command inside a sandbox with timeout and structured stdout/stderr.",
    schema: CommandRunInputSchema,
    handler: commandRun,
  },
  {
    name: "program_run",
    description: "Start a long-lived program (server) with optional healthcheck; returns process_id.",
    schema: ProgramRunInputSchema,
    handler: programRun,
  },
  {
    name: "program_stop",
    description: "Gracefully stop a program started by program_run.",
    schema: ProgramStopInputSchema,
    handler: programStop,
  },
  {
    name: "test_run",
    description: "Run a test command (unit|integration|api|e2e|custom); returns normalized TestResult.",
    schema: TestRunInputSchema,
    handler: testRun,
  },
  {
    name: "service_start",
    description: "Start a dependency service via docker-compose, docker run, or plain process.",
    schema: ServiceStartInputSchema,
    handler: serviceStart,
  },
  {
    name: "service_stop",
    description: "Stop a service started by service_start.",
    schema: ServiceStopInputSchema,
    handler: serviceStop,
  },
  {
    name: "service_logs",
    description: "Retrieve stdout/stderr for a managed service (process, docker, or compose).",
    schema: ServiceLogsInputSchema,
    handler: serviceLogs,
  },
  {
    name: "http_request",
    description: "Execute an HTTP request; enforces production-URL and network allowlist policy.",
    schema: HttpRequestInputSchema,
    handler: httpRequest,
  },
  {
    name: "browser_run",
    description: "Run Playwright browser steps against base_url; returns screenshots, console, network errors.",
    schema: BrowserRunInputSchema,
    handler: browserRun,
  },
  {
    name: "assert",
    description: "Deterministic assertion evaluator (equals/contains/http_status/json_path/json_schema/...).",
    schema: AssertToolInputSchema,
    handler: assertTool,
  },
  {
    name: "report",
    description: "Aggregate TestResult[] into a final report with summary, failures, artifacts.",
    schema: ReportInputSchema,
    handler: report,
  },
  {
    name: "test_discover",
    description: "Enumerate test files for the detected (or specified) framework; returns file list + filter example.",
    schema: TestDiscoverInputSchema,
    handler: testDiscover,
  },
  {
    name: "file_assert",
    description: "Assert file exists/absent/equals/contains/matches/json_schema. Deterministic.",
    schema: FileAssertInputSchema,
    handler: fileAssert,
  },
  {
    name: "log_search",
    description: "Regex/substring search over a managed service's logs; returns matches with line numbers.",
    schema: LogSearchInputSchema,
    handler: logSearch,
  },
  {
    name: "db_query",
    description: "Run parameterized SQL against a SQLite file inside the sandbox. Refuses production-looking paths.",
    schema: DbQueryInputSchema,
    handler: dbQuery,
  },
  {
    name: "coverage_report",
    description: "Parse istanbul/gocover/lcov coverage output into a normalized per-file summary.",
    schema: CoverageReportInputSchema,
    handler: coverageReport,
  },
  {
    name: "browser_install",
    description: "Install Playwright browser binaries into the sandbox (chromium/firefox/webkit).",
    schema: BrowserInstallInputSchema,
    handler: browserInstall,
  },
  {
    name: "semantic_evaluate",
    description: "LLM-based judgment (OpenAI-compatible). Always tagged llm_judgment; never a deterministic pass.",
    schema: SemanticEvaluateInputSchema,
    handler: semanticEvaluate,
  },
  {
    name: "kafka_produce",
    description: "Produce messages to a Kafka topic (kafkajs). Honors network allowlist on brokers.",
    schema: KafkaProduceInputSchema,
    handler: kafkaProduce,
  },
  {
    name: "kafka_consume",
    description: "Consume a bounded, seek-safe batch from a Kafka topic (kafkajs). Finite — never a live stream.",
    schema: KafkaConsumeInputSchema,
    handler: kafkaConsume,
  },
];

const server = new Server({ name: "ai-self-test", version: "0.1.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const list: Tool[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: zodToJsonSchema(t.schema) as Tool["inputSchema"],
  }));
  return { tools: list };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const t = tools.find((x) => x.name === req.params.name);
  if (!t) {
    return {
      content: [{ type: "text", text: JSON.stringify({ error: `unknown tool: ${req.params.name}` }) }],
      isError: true,
    };
  }
  try {
    const parsed = t.schema.parse(req.params.arguments ?? {});
    const result = await t.handler(parsed);
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: "text", text: JSON.stringify({ error: message }) }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("[ai-self-test] MCP server ready on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`[ai-self-test] fatal: ${err}\n`);
  process.exit(1);
});
