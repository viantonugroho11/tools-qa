# ai-self-test

[![CI](https://github.com/viantonugroho11/tools-qa/actions/workflows/ci.yml/badge.svg)](https://github.com/viantonugroho11/tools-qa/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

ai-self-test lets an AI coding agent **prove that its implementation works** by actually running it, instead of just generating code or tests.

- A framework-agnostic **Skill** (`skills/self-test/SKILL.md`) that teaches an agent how to verify its own work.
- An **MCP server** (`apps/mcp-server`) with 28 execution/testing tools. Inputs are Zod-validated and every tool returns structured evidence.
- **Sandboxes** with two runtimes:
  - `process`: command policy, workspace confinement, credential-env scrubbing, and an allowlist-enforcing **egress proxy**.
  - `docker`: read-only rootfs, all capabilities dropped, resource limits, optional seccomp profile.
- **Honest reporting**: `passed | failed | not_run | blocked | unknown`, flaky runs flagged, declared-but-unexercised test levels reported, and failures cross-referenced to the log lines that share their `x-request-id`.
- A **CLI**, a **GitHub Action** and an **MCP server Docker image**, so the same contracts run locally, in CI, and for agents that run inside containers.

## What it does

Given a coding task, an agent:

1. Understands the codebase (`project_detect`, `test_discover`).
2. Creates a sandbox (`sandbox_create`).
3. Starts dependencies (`service_start`) and the app under test (`program_run`).
4. Tests at every appropriate level:
   - `test_run` / `test_run_batch`, with per-case parsers and flake detection
   - `http_request` + `assert`
   - `browser_run`
   - `db_query`, `kafka_*`, `file_assert`, snapshots
5. Collects evidence (`timeline_get`, `log_search` by request id, `coverage_report`), iterates on failures, and produces a truthful `report`.
6. Compares against a saved baseline (`baseline_save`, `report_diff`) to catch regressions.

The MCP server never reasons about correctness. The Skill teaches the agent how to reason. That separation of concerns is the point.

```
AI Agent → Skill (what to test) → MCP (how to test) → Sandbox → Evidence → AI Agent
```

See [`docs/architecture.md`](docs/architecture.md).

## Quick start

```bash
pnpm install
pnpm build
pnpm test               # unit (mcp-server + cli)
pnpm test:integration   # real sandboxes, egress proxy, contracts
pnpm test:e2e           # sample services, real Playwright, Go
pnpm dev                # MCP server on stdio
```

Register the server with your agent (writes the config and backs up the old one):

```bash
node apps/cli/dist/index.js install-config claude-code     # or: claude | cursor | windsurf | vscode
node apps/cli/dist/index.js doctor                         # checks node, docker, sandbox image, chromium, go
```

Install the skill where your agent discovers it:

```bash
node apps/cli/dist/index.js install-skill cursor      # or: claude | codex | agents
```

See [`docs/skill.md`](docs/skill.md).

## Running inside Docker

The agent, the MCP server, or both can run in containers. The skill is Markdown and the server is a stdio process, so both work unchanged. Only the docker sandbox runtime needs the daemon.

```bash
docker build -f docker/mcp-server/Dockerfile -t ai-self-test-mcp:latest .
node apps/cli/dist/index.js install-config claude-code --docker
```

See [`docs/docker.md`](docs/docker.md) for the full matrix: agent in a container, MCP in a container, sibling containers, Docker-in-Docker.

## Contracts (CLI)

A contract is a YAML file with the steps plus the expectations. v2 adds `vars`, step references (`${steps.create.body.order.id}`), rich `expect` blocks, snapshots, browser/log steps, and `test_levels` enforcement.

```yaml
version: 2
name: orders-api
workspace: ../node-service
vars: { base: http://localhost:4211 }
test_levels: [unit, api]          # a declared level with no step is reported not_run
steps:
  - kind: test
    type: unit
    command: node --test --test-reporter=tap "tests/*.test.js"
    parser: tap                   # one result per test case
  - kind: program_start
    id: api
    command: node src/server.js
    env: { PORT: "4211" }
    healthcheck: ${vars.base}/health
  - kind: http
    id: create
    method: POST
    url: ${vars.base}/orders
    body: { product_id: P-1, amount: 10000 }
    expect: { status: 201, json_path: { "$.order.amount": 10000 } }
  - kind: http
    url: ${vars.base}/orders/${steps.create.body.order.id}
    expect: { status: 200 }
```

```bash
node apps/cli/dist/index.js run examples/contracts/orders-api-v2.yaml --out report.json --junit junit.xml
```

- JSON report goes to stdout, a human summary to stderr.
- Exit code: `0` = passed or partially_verified (add `--strict` to fail on partial), `1` = failed, `2` = invalid contract.
- The same runner is exposed to agents as the `contract_run` MCP tool.

## GitHub Action

```yaml
permissions: { contents: read, pull-requests: write }
steps:
  - uses: actions/checkout@v4
  - uses: viantonugroho11/tools-qa@v0.3.0
    with:
      contract: examples/contracts/orders-api-v2.yaml
      install-browsers: "false"
      comment-on-pr: "true"
```

What it does:

- Writes the summary to `$GITHUB_STEP_SUMMARY`.
- Uploads `report.json`, `junit.xml` and the sandbox artifacts (screenshots, traces, `audit.log`, `timeline.jsonl`).
- Updates a single PR comment instead of adding a new one each run.
- Exposes `status`, `report` and `junit` outputs.

Inputs never get interpolated into shell code.

## MCP tools

| Area | Tools |
| --- | --- |
| Discovery | `project_detect`, `test_discover` |
| Sandbox | `sandbox_create`, `sandbox_destroy`, `command_run` |
| Processes & deps | `program_run`, `program_stop`, `service_start`, `service_stop`, `service_logs` |
| Tests | `test_run` (runs/mode/parser/retry budget), `test_run_batch`, `coverage_report`, `contract_run` |
| Probes | `http_request` (x-request-id), `browser_run`, `browser_install`, `db_query`, `kafka_produce`, `kafka_consume` |
| Assertions | `assert` (incl. `snapshot_matches`), `file_assert`, `semantic_evaluate` (labelled `llm_judgment`) |
| Evidence | `log_search` (pattern / request_id), `timeline_get`, `report`, `baseline_save`, `report_diff` |

Schemas and examples: [`docs/mcp-tools.md`](docs/mcp-tools.md).

## Security model (summary)

- **Command policy** denies obvious footguns (`rm -rf /`, `sudo`, `curl | sh`, secret paths).
- **Workspace confinement**: file tools, `cwd`, snapshots and baselines cannot leave the sandbox workspace.
- **Env scrubbing**: host variables that look like credentials (`*TOKEN*`, `*SECRET*`, `*PASSWORD*`, …) are not inherited by sandboxed commands. Use `AI_SELF_TEST_ENV_PASSTHROUGH` for the ones you need.
- **Network policy**: `restricted` by default. `http_request` and `browser_run` check the allowlist, and an **egress proxy** enforces it for anything the sandbox spawns (`curl`, package managers, browsers). Presets: `@package-registries`, `@github`, `@playwright`.
- **Production guard**: URLs matching `prod|production|prd` are refused unless `AI_SELF_TEST_ALLOW_PROD=1`.
- **Secret redaction** on command output and service logs, plus an **audit log** of every tool call (hashed inputs).
- **Docker runtime** for untrusted code: read-only, no capabilities, limits, optional seccomp profile.

Details and the threat model: [`docs/security.md`](docs/security.md). To report a vulnerability, see [`SECURITY.md`](SECURITY.md).

## Configuration

All env vars are optional. The most common ones:

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_SELF_TEST_RUNTIME` | `process` | `process` or `docker` |
| `AI_SELF_TEST_TIMEOUT` | `300` | default command timeout (s) |
| `AI_SELF_TEST_NETWORK_MODE` | `restricted` | `none` / `restricted` / `open` |
| `AI_SELF_TEST_ALLOW_HOSTS` | — | comma-separated allowlist (`*.example.com`, `@package-registries`) |
| `AI_SELF_TEST_EGRESS_PROXY` | `1` | `0` disables the per-sandbox proxy |
| `AI_SELF_TEST_ENV_PASSTHROUGH` | — | credential-looking env vars to keep anyway |
| `AI_SELF_TEST_RETRY_BUDGET` / `_WINDOW_SECONDS` | `3` / `60` | identical `test_run` calls allowed per window |
| `AI_SELF_TEST_METRICS_PORT` | — | serve Prometheus metrics on `127.0.0.1:<port>/metrics` |
| `AI_SELF_TEST_ALLOW_PROD` | — | `1` lifts the production guard (don't) |

The full list, including Docker, cache, seccomp, LLM and redaction settings, is in [`docs/mcp-tools.md`](docs/mcp-tools.md#config-env-vars).

## Repository layout

```
apps/mcp-server/     MCP server (TypeScript, Zod, MCP SDK) + unit/integration/e2e tests
apps/cli/            ai-self-test CLI: run contracts, doctor, install-config, mcp
skills/self-test/    SKILL.md + references, templates, checklists, playbooks, workflows
examples/            node-service, go-service, web-app samples + contracts (incl. a negative one)
docker/sandbox/      sandbox image + hardened seccomp profile
docker/mcp-server/   image of the MCP server itself (for agents in containers)
docs/                architecture, security, docker, mcp-tools, skill, roadmap
action.yml           composite GitHub Action
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `browser_run` returns `not_run` | Run `npx playwright install chromium` (the `doctor` command tells you). |
| Sandbox cannot `pnpm install` / `go mod download` | The network is `restricted`. Add `allowHosts: ["@package-registries"]` or set `AI_SELF_TEST_ALLOW_HOSTS`. |
| `retry_budget_exceeded` | Read the failure evidence before rerunning. For deliberate reruns use `test_run { runs: N, mode: "detect_flake" }`. |
| Docker runtime unavailable | Start Docker and run `docker build -t aist-sandbox:latest docker/sandbox`, or use `runtime: "process"`. |
| Docker runtime from inside a container mounts the wrong dir | Mount the workspace at the same path, or set `AI_SELF_TEST_HOST_PATH_MAP` ([docs/docker.md](docs/docker.md)). |
| `sandbox not found` | The agent must keep the `sandbox_id`. Destroyed sandboxes cannot be reused. |

## Limitations

- The process runtime is not a jailed VM. The egress proxy is cooperative there: a program can ignore `HTTP(S)_PROXY`. Use the Docker runtime with `network: "none"` for hard isolation.
- Secret redaction is pattern-based. Do not print secrets in tests.
- Assertions are deterministic. Semantic judgments are the agent's job and are labelled `llm_judgment`.

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). Changes are tracked in [`CHANGELOG.md`](CHANGELOG.md).

## License

[MIT](LICENSE)
