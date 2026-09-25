# Changelog

All notable changes to this project are documented here. Format loosely follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [0.2.0] — 2026-09-25

### Added — new MCP tools
- `test_discover` — enumerate test files per framework (vitest/jest/playwright/gotest/pytest/node); returns file list + copy-pasteable filter example. (apps/mcp-server/src/tools/test-discover.ts)
- `file_assert` — deterministic assertion over files: `exists`, `not_exists`, `equals`, `contains`, `matches`, `json_schema`. (apps/mcp-server/src/tools/file-assert.ts)
- `log_search` — regex/substring search across a managed service's logs (process, docker, compose). (apps/mcp-server/src/tools/log-search.ts)
- `db_query` — parameterized SQL against a SQLite file inside the sandbox. Refuses production-looking paths. Lazy-loads `better-sqlite3`; returns `not_run` with reason if the driver is not installed. (apps/mcp-server/src/tools/db-query.ts)
- `coverage_report` — parse istanbul JSON, Go `-coverprofile`, or lcov info into a normalized per-file summary. (apps/mcp-server/src/tools/coverage-report.ts)
- `browser_install` — install Playwright browser binaries into the sandbox on demand. (apps/mcp-server/src/tools/browser-install.ts)

### Added — security & evidence middleware
- Secret redactor for stdout/stderr and command output: AWS access keys, GitHub tokens (`ghp_`, `gho_`), Slack tokens (`xox[abp]-`), JWTs, PEM private-key blocks, generic `Bearer` tokens, `password=…` KV pairs. Custom patterns via `AI_SELF_TEST_REDACT_PATTERNS`. (apps/mcp-server/src/security/secret-redactor.ts)
- Audit log — every `command_run` invocation writes a JSONL entry (ts, sandbox_id, command, status, exit_code, duration_ms, redaction hits) to `<artifacts>/<sandbox_id>/audit.log`. (apps/mcp-server/src/execution/audit-log.ts)

### Added — samples
- `examples/go-service` — Go HTTP service with `internal/order` package + unit tests, exercised by a new e2e suite (`apps/mcp-server/tests/e2e/go-service.test.ts`; auto-skips when Go is not installed).
- `examples/web-app` — minimal HTML app with `/login` → `/dashboard` flow suitable for `browser_run` journeys.
- `examples/contracts/orders-api.yaml` — sample contract for the new CLI.

### Added — standalone CLI and CI
- `apps/cli` (`ai-self-test`) — CLI wrapper over the MCP tools: `run <contract.yaml>`, `detect [<workspace>]`, `doctor`, `version`. Emits a JSON `report` on stdout; exits 0 on `passed | partially_verified`, 1 on `failed`. (apps/cli/src/index.ts)
- `action.yml` at repo root — reusable composite GitHub Action that installs deps, builds the toolkit, executes a contract, and posts the report to `$GITHUB_STEP_SUMMARY`.
- `.github/workflows/ci.yml` — CI that builds and runs unit/integration/e2e suites on push and PR.

### Added — docs
- `docs/roadmap.md` — 30 planned extensions grouped by priority (P0–P6) with acceptance criteria.
- `CHANGELOG.md` — this file.
- README, `docs/mcp-tools.md`, `docs/skill.md` updated with the new tool surface.

### Changed
- `apps/mcp-server` now exposes a library entry point (`./dist/index.js`) via `exports`, consumed by the CLI. The MCP stdio server remains reachable as `@ai-self-test/mcp-server/server` and via the `ai-self-test-mcp` bin.
- `command_run` result stdout/stderr pass through the secret redactor before returning to the caller.

### Fixed
- Nothing in this release fixes a shipped bug; the toolkit was greenfield in 0.1.0.

### Deferred (still in roadmap)
- Docker runtime with real container isolation, container hardening, and egress proxy (roadmap 0.1, 4.1, 4.2).
- Kafka primitives (roadmap 1.2).
- `semantic_evaluate` (LLM judge — roadmap 2.1).
- Snapshot assertions, timeline recorder, trace correlation (roadmap 2.2–2.4).
- Flake detector, retry budget, dependency cache, parallel `test_run` (roadmap 3.x).
- Framework result normalizers, contract loader v2, regression baseline (roadmap 6.x).
- Prometheus metrics and MCP client config generator (roadmap 5.3, 5.4).

Each deferred item retains its acceptance criteria in `docs/roadmap.md`.

## [0.1.0] — 2026-09-25 (initial scaffold)

### Added
- MCP server with 14 tools: `project_detect`, `sandbox_create`, `sandbox_destroy`, `command_run`, `program_run`, `program_stop`, `test_run`, `service_start`, `service_stop`, `service_logs`, `http_request`, `browser_run`, `assert`, `report`.
- Sandbox runtime (process backend), command/filesystem/network policies, production-URL guard, resource limits.
- Playwright-backed `browser_run` (screenshot + trace on failure).
- Self-test skill: `SKILL.md`, 6 references, 1 YAML contract template.
- Sample `examples/node-service` exercised by integration + e2e suites.
- `docker/sandbox/Dockerfile` for future Docker runtime.
- 33/33 tests green (22 unit, 7 integration, 4 e2e).

### Added in a follow-up commit (still 0.1.x)
- Skill expanded to 20 references + 6 templates + 3 checklists + 6 playbooks + 8 declarative workflows.
- `docs/roadmap.md` catalog of planned extensions.
