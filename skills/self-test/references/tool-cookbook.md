# Tool Cookbook — Copy-paste MCP call sequences

Every recipe assumes a Skill run in progress. Substitute `<sb>` for your `sandbox_id`.

## Recipe 1 — Detect and set up

```
project_detect { workspace: "/abs/path" }
sandbox_create { workspace: "/abs/path" }
# retain sandbox_id from response
```

## Recipe 2 — Unit tests only

```
test_run { sandbox_id: <sb>, type: "unit", command: "pnpm test" }
report { results: [<result>] }
```

## Recipe 3 — API endpoint end-to-end (no browser)

```
sandbox_create { workspace }
service_start { sandbox_id: <sb>, name: "postgres", kind: "compose", composeService: "postgres" }
program_run  { sandbox_id: <sb>, command: "pnpm start", port: 3000, healthcheck: "http://localhost:3000/health", timeout_seconds: 30 }

test_run    { sandbox_id: <sb>, type: "unit", command: "pnpm vitest run src/orders" }

# happy path
http_request { sandbox_id: <sb>, method: "POST", url: "http://localhost:3000/orders", body: { product_id: "P-1", amount: 10000 } }
assert       { kind: "http_status", actual: <status>, expected: 201 }
assert       { kind: "json_path",  actual: <body>, path: "$.order.status", expected: "created" }

# adversarial
http_request { ..., body: { product_id: "P-1", amount: -1 } }
assert       { kind: "http_status", actual: <status>, expected: 400 }

program_stop  { sandbox_id: <sb>, process_id: <pid> }
service_stop  { sandbox_id: <sb>, name: "postgres" }
report        { results: [...] }
sandbox_destroy { sandbox_id: <sb> }
```

## Recipe 4 — Browser flow (login → dashboard)

```
service_start / program_run  # same as recipe 3
browser_run {
  sandbox_id: <sb>,
  base_url: "http://localhost:3000",
  trace: true,
  steps: [
    { action: "goto", url: "/login" },
    { action: "fill", selector: "#email",    value: "test@example.com" },
    { action: "fill", selector: "#password", value: "test-password" },
    { action: "click", selector: "button[type=submit]" },
    { action: "wait_for", selector: "[data-testid=dashboard]", timeout_ms: 5000 },
    { action: "assert_visible", selector: "[data-testid=dashboard]" },
    { action: "screenshot", name: "dashboard" }
  ]
}
```

## Recipe 5 — DB migration up/down/up

```
service_start { sandbox_id: <sb>, name: "postgres", kind: "compose", composeService: "postgres" }
command_run   { sandbox_id: <sb>, command: "pnpm migrate up",   timeout_seconds: 60 }
command_run   { sandbox_id: <sb>, command: "pnpm migrate down", timeout_seconds: 60 }
command_run   { sandbox_id: <sb>, command: "pnpm migrate up",   timeout_seconds: 60 }
# assert schema by running a query the new column requires
```

## Recipe 6 — Isolate flake

```
test_run { sandbox_id: <sb>, type: "unit", command: "pnpm vitest run src/flaky.test.ts", timeout_seconds: 30 }
# if failed:
service_logs { sandbox_id: <sb>, name: "api", tail: 500 }
# rerun once with seeded random / fixed clock
test_run { sandbox_id: <sb>, type: "unit", command: "SEED=1 pnpm vitest run src/flaky.test.ts" }
# do NOT rerun blindly — see nondeterminism.md
```

## Recipe 7 — Reproduce-first bugfix

```
# 1. Write the failing test that captures the bug (edit files locally, not via MCP)
test_run { sandbox_id: <sb>, type: "unit", command: "pnpm vitest run src/bug.test.ts" }
# assert this fails — that's the bug reproduced
# 2. Fix the code
# 3. Rerun
test_run { sandbox_id: <sb>, type: "unit", command: "pnpm vitest run src/bug.test.ts" }
# now must pass — plus full regression
test_run { sandbox_id: <sb>, type: "unit", command: "pnpm test" }
```

## Recipe 8 — Post-fix report

```
report {
  results: [<every TestResult from the run>],
  evidence: [
    { kind: "http_response", data: { status: 201, ... }, timestamp: "..." },
    { kind: "browser_screenshot", data: { path: "artifacts/.../dashboard.png" }, timestamp: "..." }
  ],
  notes: "e2e trace at artifacts/.../trace.zip"
}
```

## What not to do

- Do not call `command_run "rm -rf ..."` to "clean up" — the sandbox is torn down by `sandbox_destroy`.
- Do not call `command_run "curl ..."` when `http_request` is the intended tool — you lose the policy layer.
- Do not compose your own retry loop; call `test_run` once per intentional run.
- Do not call `sandbox_destroy` before `report` — you lose artifact paths.
