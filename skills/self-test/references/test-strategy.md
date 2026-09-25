# Test Strategy

Pick the minimum sufficient set — more tests slow the loop and add flakiness.

## Levels

- **static** — type check, lint. Fast, catches shape errors.
- **unit** — pure functions, in-process, no I/O.
- **integration** — module + real dependency (DB, Redis, filesystem).
- **api** — running service + HTTP over the wire.
- **e2e** — full stack + real browser via Playwright.

## Decision heuristic

- Pure function, no external effects → unit only.
- Reads/writes a DB → integration.
- New HTTP endpoint → api (plus unit for logic branches).
- User-facing journey (login, checkout, dashboard) → e2e mandatory.
- Security-sensitive (auth, permissions) → include adversarial cases at every level.

## Anti-patterns

- Testing the framework, not your code.
- Mocking the thing under test.
- 100% coverage as a goal — coverage of important behavior is what matters.
- Snapshot tests for volatile output (timestamps, uuids).
