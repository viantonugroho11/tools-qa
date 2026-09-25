# Playbook — Security review pass

Use when the task involves auth, authorization, input handling, secrets, or cryptography — or when the user asks for a security check.

## Contract additions

Add to the test contract:

```yaml
security_checks:
  - authentication
  - authorization / IDOR
  - injection (SQL / NoSQL / command / path / LDAP as applicable)
  - XSS / CSRF (if UI)
  - secret handling
  - rate limiting
  - session
```

## Steps

1. **Enumerate surfaces**
   - Every endpoint touched.
   - Every input field new or modified.
   - Every log line that includes user-supplied data.
   - Every file / DB row created or modified with user input.

2. **Authentication** — see `references/security-testing.md` §Authentication.
   - `http_request` with no / bad / expired / other-user token → `assert http_status 401 or 403`.

3. **Authorization / IDOR**
   - Two users. User B's token attempting User A's resource → 403 or 404 (not leak).
   - Admin escalation → audited, never silent.

4. **Injection**
   - Payloads per `references/security-testing.md` §Injection.
   - Endpoint responses show the payload as data, never as executed content or SQL error dump.

5. **XSS / CSRF (if UI)**
   - `browser_run` with a script payload in a text field → renders as text, not as script.
   - Verify CSP header on response.
   - State-changing endpoints refuse without CSRF token / correct SameSite.

6. **Secrets**
   - Grep the diff for accidental commits: `rg -i 'AKIA|BEGIN PRIVATE KEY|ghp_|xoxb-|password\s*=' <changed-files>`.
   - Ensure no test writes a real credential to stdout.

7. **Rate limiting**
   - Fire N rapid `http_request` calls. Expect 429 after threshold.
   - Verify `Retry-After` header present.

8. **Session**
   - Cookie flags: `HttpOnly`, `Secure`, `SameSite`.
   - Logout invalidates the session server-side, not just client-side.

9. **Dependency CVEs**
   - `command_run { command: "npm audit --production" }` (or `pip-audit`, `go list -m -json all | ...`).
   - New CRITICAL / HIGH → block, escalate.

10. **Report**
    - `Security PASS / FAIL <n>/<total>` line in the SELF-TEST REPORT.
    - Each finding: one line, quoting the decisive evidence, linking `[file](file:line)`.

## Escalation triggers

- Finding requires touching production to verify → escalate (`references/human-escalation.md`).
- Vulnerability appears exploitable and unpatched → escalate immediately; do not include the PoC in a shared channel unless the user explicitly consents.

## Gotchas

- "It's an internal service" is not a defense. Test as if the network is hostile.
- Blocking a payload at the WAF layer is not a fix — the code must also be safe.
- Rate limits per-server not per-user are trivially abused with many clients.
