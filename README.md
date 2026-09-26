# ai-self-test

Give an AI coding agent the ability to **prove that its implementation works** — by actually executing it — rather than merely generating code or tests.

- A framework-agnostic **Skill** (`skills/self-test/SKILL.md`) that teaches an agent how to verify its own work.
- An **MCP server** (`apps/mcp-server`) exposing 14 execution/testing tools with Zod-validated inputs and structured evidence outputs.
- A **process-based sandbox** with command policy, network allowlist, resource limits, and an optional Docker runtime.
- **Playwright**-backed E2E with screenshots, console, network capture, and trace-on-failure.
- A **normalized report** with `passed | failed | not_run | blocked | unknown` — no rounding up.

## What this project does

An AI agent, given a coding task, will:
1. Understand the codebase (`project_detect`).
2. Create a sandbox (`sandbox_create`).
3. Start dependencies (`service_start`), the app under test (`program_run`).
4. Run tests at every appropriate level (`test_run`, `http_request`+`assert`, `browser_run`).
5. Collect evidence, iterate on failures, and produce a truthful report (`report`).

The MCP server never reasons about correctness. The Skill teaches the agent how to reason. Separation of concerns is the point.

## Architecture

See [`docs/architecture.md`](docs/architecture.md).

```
AI Agent → Skill (what to test) → MCP (how to test) → Sandbox → Evidence → AI Agent
```

## Repository layout

```
apps/mcp-server/          # MCP server (TypeScript, Zod, MCP SDK) + its tests
apps/cli/                 # standalone `ai-self-test` CLI over the MCP tools
skills/self-test/         # SKILL.md + references + templates + playbooks + workflows
examples/node-service/    # sample Node HTTP service used by integration+e2e
examples/go-service/      # sample Go HTTP service used by e2e
examples/web-app/         # sample static /login → /dashboard app for browser_run
examples/contracts/       # sample CLI contracts
docker/sandbox/           # Dockerfile for Docker runtime
docs/                     # architecture, security, mcp-tools, skill, roadmap
```

## Quick start

```bash
pnpm install
pnpm build
pnpm test               # unit tests
pnpm test:integration   # lifecycle tests against real sandbox
pnpm test:e2e           # spins up sample service, hits /orders
pnpm dev                # run MCP server on stdio
```

## Standalone CLI

```bash
pnpm --filter @ai-self-test/cli build
node apps/cli/dist/index.js run examples/contracts/orders-api.yaml
node apps/cli/dist/index.js detect .
node apps/cli/dist/index.js doctor
```

## GitHub Action

```yaml
- uses: viantonugroho11/tools-qa@v0.2.0
  with:
    contract: examples/contracts/orders-api.yaml
```

Exposes the final report at `$GITHUB_STEP_SUMMARY` and the `status` output.

## MCP client config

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

See [`docs/mcp-tools.md`](docs/mcp-tools.md) for every tool and its schema, and [`docs/security.md`](docs/security.md) for the threat model.

## Skill

See [`docs/skill.md`](docs/skill.md) and [`skills/self-test/SKILL.md`](skills/self-test/SKILL.md).

## Security model summary

- Command policy denies obvious footguns (`rm -rf /`, `sudo`, `curl | sh`, secret paths).
- Production URL guard blocks anything matching `prod|production|prd` unless explicitly allowed.
- Network mode defaults to `restricted` (localhost + explicit allowlist).
- Sandboxes have per-command timeouts and process caps.
- Docker runtime available for isolation of untrusted code paths.

## Configuration

Env vars (all optional):

- `AI_SELF_TEST_RUNTIME` — `process` (default) or `docker`.
- `AI_SELF_TEST_TIMEOUT` — default command timeout in seconds.
- `AI_SELF_TEST_ARTIFACTS_DIR` — where screenshots/traces land.
- `AI_SELF_TEST_NETWORK_MODE` — `none | restricted | open`.
- `AI_SELF_TEST_ALLOW_HOSTS` — comma-separated allowlist.
- `AI_SELF_TEST_ALLOW_PROD` — set to `1` to lift the production-URL guard (do not do this).

## Example workflow

Given: `Add POST /orders endpoint`.

1. `project_detect` → node + vitest.
2. `sandbox_create`.
3. Implement the endpoint.
4. `test_run unit` — logic branches.
5. `program_run` — start the service.
6. `http_request` × N → `assert http_status` / `json_path`.
7. `browser_run` — if there's a UI.
8. `report` — final PASS / PARTIALLY_VERIFIED / FAILED.

## Troubleshooting

- Playwright browsers missing → `npx playwright install chromium`.
- Docker runtime unavailable → the server refuses `runtime: "docker"` with a clear error; use `process` or install Docker.
- Tests time out → raise `timeout_seconds` per call, or `AI_SELF_TEST_TIMEOUT` globally.
- Sandbox not found → the agent must retain the `sandbox_id`; destroyed sandboxes cannot be reused.

## Limitations

- Process runtime is not a jailed VM. Use the Docker runtime (or a disposable VM) when you don't trust the code.
- No secret scrubbing in logs — do not print secrets in your tests.
- Assertion engine is deterministic — semantic ("is this docstring good?") judgments are your job, and must be labelled as `llm_judgment` in evidence.

## License

MIT (add your own).
