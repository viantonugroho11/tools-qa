# Evidence

Every execution produces evidence — reason from that, not from what you expect the code to do.

## What counts as evidence

- Exit code (from `command_run` / `test_run`).
- Stdout / stderr (truncated to 200 KB by default).
- HTTP status + response body (from `http_request`).
- Assertion result object (from `assert`).
- Browser screenshot (from `browser_run`).
- Browser console messages / network errors.
- Playwright trace (`trace: true`).
- Service logs (from `service_logs`).

## Deterministic first

Use `assert` for anything with a well-defined comparison: equals, contains, regex, http_status, json_path, json_schema, exit_code, stdout_contains. This is a pure function — no LLM, no I/O, no ambiguity.

## LLM evaluation

Reserve LLM judgment for semantic questions where no deterministic check exists — generated prose quality, docs clarity, semantic equivalence between two phrasings. When you use LLM judgment, tag the result as `llm_judgment` in the evidence array and NEVER report it as an equivalent of a deterministic pass.

## Truncation

If a log or body is truncated, mark it explicitly. Ambiguity from truncation is `UNKNOWN`, not `PASS`.
