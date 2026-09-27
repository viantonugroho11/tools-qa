# Security Policy

This toolkit executes code on behalf of AI agents, so security bugs matter here more than usual.

## Reporting a vulnerability

Do **not** open a public issue. Use GitHub's private vulnerability reporting instead: the repository's **Security** tab → **Report a vulnerability**.

Please include:

- the affected version or commit;
- the tool or component (for example `service_start`, the egress proxy, the docker runtime, the GitHub Action);
- a minimal reproduction: tool inputs or a contract YAML;
- the impact, such as sandbox escape, reading files outside the workspace, credential exposure, policy bypass, or injection.

We aim to acknowledge reports within 3 working days and to ship a fix or mitigation for confirmed high-severity issues within 14 days.

## In scope

- Escaping workspace confinement, or leaking host credentials into sandbox output.
- Bypassing the command policy, network allowlist, egress proxy or production guard in a way the docs say is enforced.
- Command or shell injection through tool inputs, contract files, or Action inputs.
- Docker runtime hardening flags not being applied.

## Out of scope

These are documented limitations, see [docs/security.md](docs/security.md):

- Raw-socket egress from a *process*-runtime sandbox (the proxy is cooperative there).
- Anything that requires a malicious operator, or a host that is already compromised.
- Secrets printed by tests in formats the redactor does not recognize.

## Supported versions

Only the latest minor release gets security fixes.
