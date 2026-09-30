# Adversarial Testing

Generate inputs that try to break the implementation.

## Input classes

- Empty: `""`, `[]`, `{}`, no body.
- Null / undefined.
- Zero and negative numbers where positive is expected.
- Max integer / max string length.
- Duplicate keys, duplicate submissions.
- Invalid UUIDs, malformed JSON, wrong content-type.
- Missing auth, expired token, wrong role.
- Timeouts and dependency failures (kill Redis mid-request). Structured version: [chaos-testing.md](chaos-testing.md).
- Retry storms.

## Concurrency and races

A single request passing says nothing about two at once. For endpoints that write:

1. Fire N identical requests in parallel (N = 10–50), e.g. `command_run { command: "seq 20 | xargs -P20 -I{} curl -s -o /dev/null -w '%{http_code}\\n' -X POST -H 'Idempotency-Key: k1' localhost:3000/orders" }`.
2. Assert the invariant on the resulting state, not on the responses: one row created, balance debited once, counter == N, no duplicate unique keys.
3. Repeat with different keys to check the lock isn't global (throughput should not collapse to serial).
4. For read-modify-write paths (balance, stock, quota): run concurrent decrements that together exceed the limit; the total must never go negative.

Report observed status-code distribution and final state. A race that shows up in 1 of 5 runs is a FAIL, not a flake.

## Beyond hand-picked inputs

- Random inputs against an invariant: [property-based-testing.md](property-based-testing.md).
- High-volume malformed input: [fuzz-testing.md](fuzz-testing.md).
- Do the tests catch anything at all: [mutation-testing.md](mutation-testing.md).

## Web-specific

- Invalid form values (client bypass).
- Expired session cookie.
- Direct URL access to authenticated route.
- Missing CSRF / token.
- Refresh mid-operation.
- Double-submit.
- Network offline mid-request.

## Reporting

Each adversarial case is its own `TestResult`. Do not fold them into the happy-path result. Failure of the happy path is a different signal from failure of an edge case, and users need both.
