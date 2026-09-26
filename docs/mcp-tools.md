# MCP Tools

All tools live under `apps/mcp-server/src/tools/*.ts` and are wired in `server.ts`. Each has a Zod input schema and returns JSON.

| Tool | Purpose |
| --- | --- |
| `project_detect` | Detect languages, test frameworks, infra, and scripts in a workspace. |
| `sandbox_create` | Create an isolated execution environment; returns `sandbox_id`. |
| `sandbox_destroy` | Kill processes/services and drop the sandbox. |
| `command_run` | Run a shell command; policy + timeout + stdout/stderr. |
| `program_run` | Start a long-lived process with an optional healthcheck. |
| `program_stop` | Gracefully stop a `program_run` process. |
| `test_run` | Run a test command (`unit`/`integration`/`api`/`e2e`/`custom`); normalized `TestResult`. |
| `service_start` | Start a dependency service (compose / docker / process). |
| `service_stop` | Stop a service started by `service_start`. |
| `service_logs` | Retrieve logs for a managed service. |
| `http_request` | HTTP client with production-URL guard and host allowlist. |
| `browser_run` | Playwright step DSL; screenshots, console, network, trace on failure. |
| `assert` | Deterministic assertion evaluator. Never uses an LLM. |
| `report` | Aggregate `TestResult[]` into summary + status (passed/failed/partially_verified). |
| `test_discover` | Enumerate test files for the detected (or specified) framework; returns file list + filter example. |
| `file_assert` | Assert file exists/absent/equals/contains/matches/json_schema. Deterministic. |
| `log_search` | Regex/substring search over a managed service's logs; returns matches with line numbers. |
| `db_query` | Parameterized SQL against a SQLite file in the sandbox. Refuses production-looking paths. |
| `coverage_report` | Parse istanbul/gocover/lcov coverage output into a normalized per-file summary. |
| `browser_install` | Install Playwright browser binaries into the sandbox (chromium/firefox/webkit). |
| `semantic_evaluate` | LLM-based judgment (OpenAI-compatible endpoint). Always tagged `llm_judgment`; never a deterministic pass. |
| `kafka_produce` | Produce messages to a Kafka topic (kafkajs). Honors network allowlist on brokers. |
| `kafka_consume` | Consume a bounded, seek-safe batch from a Kafka topic. Finite — never a live stream. |

## Assertion kinds

`equals`, `not_equals`, `contains`, `matches` (regex), `json_schema`, `http_status`, `json_path`, `exit_code`, `stdout_contains`, `stdout_not_contains`.

## Test result statuses

`passed` | `failed` | `not_run` | `blocked` | `unknown`. The agent must preserve these — never round `not_run` up to `passed`.

## MCP client config

Claude Code (`~/.claude.json` or per-project `.mcp.json`):

```json
{
  "mcpServers": {
    "ai-self-test": {
      "command": "node",
      "args": ["<repo>/apps/mcp-server/dist/server.js"]
    }
  }
}
```

Cursor / generic clients: use the same command; the transport is stdio.

## Config env vars

- `AI_SELF_TEST_RUNTIME=process|docker`
- `AI_SELF_TEST_TIMEOUT=<seconds>`
- `AI_SELF_TEST_ARTIFACTS_DIR=<path>`
- `AI_SELF_TEST_NETWORK_MODE=none|restricted|open`
- `AI_SELF_TEST_ALLOW_HOSTS=host1,host2`
- `AI_SELF_TEST_ALLOW_PROD=1` (never set by default)
- `AI_SELF_TEST_REDACT_PATTERNS=<name>::<regex>[;<name>::<regex>...]` — extra secret-redaction patterns
- `AI_SELF_TEST_LLM_BASE_URL`, `AI_SELF_TEST_LLM_API_KEY`, `AI_SELF_TEST_LLM_MODEL` — OpenAI-compatible endpoint for `semantic_evaluate`

## Docker runtime

`sandbox_create` with `runtime: "docker"` runs commands inside a per-sandbox container via `docker exec`. Hardening: `--read-only` rootfs, `--tmpfs /tmp` + `/workspace/.sandbox`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--pids-limit`, `--memory`, `--cpus` from the sandbox limits. The workspace is bind-mounted at `/workspace`.

Prerequisites:
- Docker daemon running. `sandbox_create` fails fast with a clear error otherwise.
- The sandbox image built: `docker build -t aist-sandbox:latest docker/sandbox`.

`sandbox_destroy` force-removes the container.
