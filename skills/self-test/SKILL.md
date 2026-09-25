---
name: self-test
description: Verify that your implementation actually works by executing it, not by describing it. Runs tests, launches services, drives browsers, aggregates evidence, and iterates on failures. Use before claiming any coding task complete.
---

# Self-Test Skill

You just changed code. Do not say "tests passed" unless a test actually ran and returned a passing result via one of the MCP tools below. This skill tells you how to prove the change works.

Never confuse:
- `PASS` — a real execution completed and its assertions succeeded.
- `FAIL` — a real execution completed and its assertions failed.
- `NOT_RUN` — the check should have run but couldn't (missing tool, missing dep, blocked by policy).
- `BLOCKED` — dependency failed (DB won't start, service down).
- `UNKNOWN` — the evidence is ambiguous — do not report it as PASS.

## Available MCP tools

Execution primitives (all in this repo's MCP server):
`project_detect`, `sandbox_create`, `sandbox_destroy`,
`command_run`, `program_run`, `program_stop`,
`test_run`, `service_start`, `service_stop`, `service_logs`,
`http_request`, `browser_run`, `assert`, `report`.

The MCP server never reasons about correctness — it only executes and returns evidence. All reasoning happens here.

## Phase 1 — Understand

Before writing any test:
1. Call `project_detect` on the workspace. Read the response: languages, test frameworks, Docker, existing scripts.
2. Read the changed files and any tests that already cover them.
3. Read CI config (`.github/workflows`, etc.) — mirror what CI does; don't invent new frameworks.

Do not invent test infrastructure. If the project uses `vitest`, use `vitest`. If it has a Makefile target `make test`, use that.

## Phase 2 — Build a test contract

Load `references/test-strategy.md`. Write (mentally, or as a YAML file for complex changes) a contract listing:
- Expected behavior — what SHOULD happen for correct input?
- Invariants — what must always be true (e.g. amount > 0, HTTP 201 on success)?
- Edge cases — empty, null, zero, negative, max, unicode.
- Regression risks — what nearby behavior could this break?
- External dependencies — does this need a DB, Kafka, Redis, a browser?

## Phase 3 — Pick minimum sufficient test levels

Match your change to the pattern:

| Change kind | Levels |
| --- | --- |
| Pure helper / formatter | static + unit |
| Data-access / repository | static + unit + integration |
| New API endpoint | static + unit + integration + api |
| Auth / checkout / payment / dashboard | static + unit + integration + api + e2e |

See `references/e2e-testing.md` for when E2E is mandatory. Never mark an e2e-required flow as complete without running the browser test.

## Phase 4 — Execute

```
sandbox_create(workspace) → sandbox_id
    ↓
service_start(...)     # only if dependencies needed
program_run(...)       # only if the app itself is under test
    ↓
test_run(type=unit)
test_run(type=integration)
test_run(type=api)     # via http_request + assert
browser_run(...)       # if e2e
    ↓
report(results)
    ↓
sandbox_destroy(sandbox_id)
```

Collect every result. Do not aggregate manually — feed each `test_run` / assertion result into `report`.

## Phase 5 — Failure loop

See `references/failure-analysis.md`.

```
RUN → FAIL → inspect evidence (stdout/stderr/screenshot/logs)
           → identify root cause (code bug? test bug? env issue?)
           → modify implementation
           → rerun ONLY the failing test (fast)
           → rerun regression suite (broad)
```

Do not rerun the same failing test with no change — that's noise. If nondeterminism is suspected, say so explicitly and rerun with seeded state.

## Phase 6 — Adversarial

For any non-trivial change, add hostile inputs. See `references/adversarial-testing.md`. At minimum try: empty, null, zero, negative, max, duplicate, malformed. For web flows: expired session, direct URL, double-submit, refresh mid-op.

## Phase 7 — Report

Call `report` with every `TestResult`. Then translate its JSON into the human-readable SELF-TEST REPORT block:

```
SELF-TEST REPORT
Build        PASS
Unit         PASS 42/42
Integration  PASS 18/18
API          PASS 12/12
E2E          PASS 5/5
Regression   PASS
Artifacts    - playwright-trace.zip
Final status PASS
```

If any level was skipped, mark it `NOT_RUN` with a reason, and set the final status to `PARTIALLY_VERIFIED`. Never round up.

## Golden rules

1. Evidence over assumptions. If you didn't see the exit code / HTTP status / screenshot, it didn't happen.
2. Deterministic assertions first (`assert` tool). Use LLM judgment only as `references/evidence.md` allows.
3. No production access. `checkProductionUrl` rejects prod hostnames by default; do not override.
4. One iteration = one change. Trace the failure, patch, rerun, note what changed.
5. Distinguish PASS / FAIL / NOT_RUN / BLOCKED / UNKNOWN in every report you give the user.
