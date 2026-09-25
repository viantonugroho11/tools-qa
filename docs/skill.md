# The Self-Test Skill

Source: [`skills/self-test/SKILL.md`](../skills/self-test/SKILL.md)

## Install (Claude Code)

```
mkdir -p ~/.claude/skills/self-test
cp -r skills/self-test/* ~/.claude/skills/self-test/
```

Or symlink for hot-editing:

```
ln -s "$(pwd)/skills/self-test" ~/.claude/skills/self-test
```

## Structure

- `SKILL.md` — the entry point the agent reads. Phases 1–7 and the golden rules.
- `references/*.md` — loaded on demand for deeper guidance (test strategy, regression, adversarial, e2e, evidence, failure analysis).
- `templates/self-test.yaml` — the machine-readable test contract format.

## What the skill enforces

- Never claim "tests passed" unless a real MCP tool call produced a passing result.
- Distinguish PASS / FAIL / NOT_RUN / BLOCKED / UNKNOWN in the final report.
- Choose minimum sufficient test levels — don't run e2e for a helper change.
- Read failure evidence before touching code. No blind reruns.
- E2E is mandatory for real user journeys (login, checkout, dashboard, permissions).
- Deterministic assertions preferred; LLM judgment only for semantic checks and always labelled.
