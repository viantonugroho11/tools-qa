# Ticket write-back (opt-in)

Loaded by step 7 of [`../playbooks/ticket.md`](../playbooks/ticket.md). Only do this when the user asks for it ("post the result to the ticket", "update the QA field"). Running a self-test never writes to Jira on its own.

The MCP server has no Jira access. You write through the Atlassian MCP, as the user.

## Rules

1. **Show, then ask.** Before any write, show the user the exact comment text and/or field change, and which issue it goes to. Wait for a clear yes. A yes covers that one write, not later ones.
2. **Never transition the issue** (To Do → In Review → Done). That's the team's call.
3. **Never overwrite a field you didn't read first.** Read the current value, show old → new.
4. **Field ids come from the project, not guesses.** Look the QA field up in the issue-type field metadata. If it isn't there, say so and skip the field.
5. **No secrets, no internal-only paths** in the comment. Artifact paths on the agent's machine mean nothing to readers; attach the file or link a CI artifact instead, or leave it out.
6. **One comment per run.** If you are re-running after a fix, post a new comment that says it supersedes the previous one; don't edit history.

## Comment template

Keep it short; the ticket is not the place for logs.

```
Self-test — <PASS | PARTIALLY_VERIFIED | FAIL>
Commit: <short sha> on <branch>
AC source: <jira:KEY | confluence:<pageId>@<version> | user>

| AC | Status | Evidence |
| AC-1 | passed | <check or test case name> |
| AC-2 | manual | <reason> |
| AC-3 | not_covered | — |

Runner: <browser_run | project Playwright>, base URL <url>, stubbed: <services or "none">
Not run: <level — reason>   (omit when empty)
Artifacts: <CI artifact link or attached file names>   (omit when empty)
```

Fill the table from `report.ac_matrix`, not from memory.

## QA field

Typical fields hold an environment or a verdict (e.g. `[QA] Devbox`). Set it only to a value the user named. If the verdict is `PARTIALLY_VERIFIED`, don't set a field that means "QA passed".
