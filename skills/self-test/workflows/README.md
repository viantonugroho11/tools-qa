# Workflows

Executable orchestration scripts an agent (or the planned standalone CLI, see `docs/roadmap.md` §5.1) can consume. Each workflow file is a YAML plan that expands into an ordered series of MCP tool calls with named outputs the next step can reference.

## Format

```yaml
name: <workflow-slug>
description: <one line>
inputs:
  <name>:
    type: string | number | boolean
    default: <optional>
    description: <one line>
steps:
  - id: <step-id>
    tool: <MCP tool name>
    args:
      <arg>: <literal-or-${ref}>
    depends_on: [<step-id>, ...]     # optional
    on_error: continue | fail        # default: fail
    capture:
      <var>: <json_path from result>
final_report:
  results: ${*.test_result}
  evidence: ${*.evidence}
```

References use `${step_id.captured_var}`. `${*.x}` collects `x` from every step that captured it.

The current MCP server doesn't execute workflows directly — the agent reads a workflow, walks it step by step, and issues the tool calls. The planned CLI will execute them autonomously.

## Files

- `full-verification.yaml` — the whole ladder: detect → sandbox → services → app → unit → integration → api → e2e → report.
- `api-only.yaml` — for API changes: unit + integration + api, no browser.
- `bugfix.yaml` — reproduce → fix → verify + regression.
- `refactor.yaml` — characterization → refactor → same-outputs check.
- `upgrade-dep.yaml` — baseline → bump → typecheck → tests → smoke.
- `security-pass.yaml` — auth + authz + injection + secrets + CVE scan.
- `flake-hunt.yaml` — deterministic repro of an intermittent failure.
- `ci-mirror.yaml` — replay the exact steps the repo's CI runs.
- `chaos.yaml` — stop a dependency, assert graceful degradation, restart it, assert recovery.
