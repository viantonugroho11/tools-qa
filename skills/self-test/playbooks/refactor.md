# Playbook — Behavior-preserving refactor

Use when the task is "clean up / restructure / rename / extract, keep behavior identical".

## Rule zero

If you cannot describe the current behavior, you cannot refactor safely. Capture it first.

## Steps

1. **Enumerate current behavior**
   - Read all tests that cover the code to be refactored. Note which invariants they assert.
   - Grep for callers of the symbols being moved / renamed.

2. **Characterization tests**
   - If coverage is thin, add tests that pin the current outputs for a set of representative inputs. Do NOT change the code yet. These tests are the safety net.
   - `test_run` them — they must PASS on the un-refactored code.

3. **Refactor incrementally**
   - Small step, rerun tests. Small step, rerun tests. Never a big-bang change.
   - After each step, `test_run` on the affected suite.

4. **API compatibility**
   - If the refactor changes public API (function signature, module export), update callers in the same commit. Do NOT leave the codebase mid-refactor.

5. **Behavior diff**
   - Explicit assertion: outputs before === outputs after, for every characterization case.
   - If outputs differ, that's a behavior change, not a refactor. Stop and reclassify the task.

6. **Regression**
   - Full test suite that CI runs. Green.
   - Type check strict.
   - Lint clean.

7. **Report**
   - Note: "No new behavior. Characterization tests X, Y, Z locked before change; identical after."

## Gotchas

- Renaming without updating callers → immediate typecheck fail. Do this in the same commit.
- Refactor that "cleans up" a private helper someone else was calling via reflection / stringly-typed key.
- Comment / docstring drift — update where they describe behavior; kill stale comments.
- Scope creep — see `references/scope-discipline.md`.
