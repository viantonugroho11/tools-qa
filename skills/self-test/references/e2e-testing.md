# E2E Testing

E2E is expensive; do not run it for pure-function changes. Do run it when the change touches a real user journey.

## Mandatory E2E triggers

- Login / signup / logout
- Password reset / MFA
- Checkout / payment
- Order creation
- Dashboard (any critical rendering path)
- Permission / role behavior
- Public-facing marketing → app transitions

## Playwright via `browser_run`

Use the step DSL — one call per journey. Always finish with an `assert_visible` or `assert_url` step; a green run that only navigated proves nothing.

```json
{
  "sandbox_id": "...",
  "base_url": "http://localhost:3000",
  "steps": [
    { "action": "goto", "url": "/login" },
    { "action": "fill", "selector": "#email", "value": "test@example.com" },
    { "action": "fill", "selector": "#password", "value": "pw" },
    { "action": "click", "selector": "button[type=submit]" },
    { "action": "assert_visible", "selector": "[data-testid=dashboard]" }
  ],
  "trace": true
}
```

## Failure evidence

On failure, `browser_run` returns:
- screenshot (`failure-step-N.png`)
- last URL
- console messages
- network errors
- trace zip (when `trace: true`)

Read them before proposing a fix.

## Not run

If Playwright isn't installed or the browser bundle is missing, the tool returns `status: "not_run"` with a reason. Do NOT claim E2E passed. Set the level to `NOT_RUN` in the final report and the overall status to `PARTIALLY_VERIFIED`.
