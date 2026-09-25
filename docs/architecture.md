# Architecture

```
AI Agent
  │
  ▼
Self-Test Skill      (skills/self-test/SKILL.md)
  │                   decides WHAT to test
  ▼
Self-Test MCP        (apps/mcp-server)
  │                   executes HOW to test
  ▼
Sandbox Runtime      (runtime/*)
  │
  ├── command executor / process manager / test runner
  ├── service manager (compose / docker / process)
  ├── HTTP client (undici, with policy)
  ├── Playwright browser
  └── artifact + evidence collector
  │
  ▼
Test Evidence        (testing/*)
  │                   normalized TestResult, Evidence, Artifact
  ▼
AI Agent             (interprets, iterates)
```

## Layers

- **skills/self-test** — Markdown, agent-facing. No code executes here. It teaches the model how to reason about tests, evidence and iteration.
- **apps/mcp-server** — the MCP server. Registers 14 tools (13 spec tools + `program_stop`). Each tool has a Zod schema, is dispatched from `server.ts`, and delegates to `runtime` / `execution` / `testing`.
- **runtime/** — sandbox registry. Currently a process runtime (`ChildProcess`, cwd-scoped, policy-enforced). Docker runtime is a pluggable strategy — `sandbox_create` accepts `runtime: "docker"` and the same tool API applies (see `docker/sandbox/Dockerfile`).
- **execution/** — command executor, process manager (with healthcheck), test runner, artifact manager.
- **testing/** — deterministic `assert` engine and normalized result types. Pure functions; unit-tested.
- **security/** — command policy, filesystem policy, network policy, production-URL guard.
- **config/** — env-driven config (`AI_SELF_TEST_*`).

## Why a strategy pattern for runtime

Docker-in-Docker adds latency and setup complexity that hurts the inner loop. Process runtime + strong policy covers 80% of real dev tasks (unit, integration, api, e2e against localhost). Docker runtime is available for hostile-code scenarios and for parity with CI. Callers pick per-sandbox; the tool surface is identical.

## Evidence, not opinion

`assert` is a pure function over data. There is no LLM in the MCP server. The agent may perform LLM judgment separately and record it as `evidence` of kind `llm_judgment` — never rebadged as a pass.
