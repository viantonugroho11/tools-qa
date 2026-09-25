# Handoff Checklist

Use when the task spans sessions, hands to another agent, or lands in a PR the human will finish.

## Persisted in the PR description

- [ ] What changed, in the change's own terms — not "I ran tests".
- [ ] Test contract summary (invariants, adversarial cases).
- [ ] The SELF-TEST REPORT block (from the run).
- [ ] Any `NOT_RUN` levels + the recovery command.
- [ ] Out-of-scope findings surfaced, as separate follow-up suggestions.
- [ ] Links to artifacts (screenshots, traces) uploaded to CI.

## Persisted in agent memory (per `memory-hooks.md`)

- [ ] Non-obvious repo conventions discovered.
- [ ] Feedback preferences confirmed or corrected mid-run.
- [ ] References to external systems named by the user during the run.

## Do not persist

- [ ] Failing intermediate states (they're in git).
- [ ] Task-specific TODOs (they're in the PR).
- [ ] Passwords, tokens, secrets — ever.

## For the next agent to succeed

- [ ] Sandbox is destroyed (no orphan process holding a port).
- [ ] Test DB tables cleaned up (if using an external test DB).
- [ ] No `.env.local` created that isn't gitignored.
- [ ] Any newly-added test file has a corresponding invariant in the contract, so the reason for its existence is retrievable.
