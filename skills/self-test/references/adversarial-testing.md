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
- Timeouts and dependency failures (kill Redis mid-request).
- Concurrent requests / idempotency check.
- Retry storms.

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
