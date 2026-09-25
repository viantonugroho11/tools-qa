# Playbook — Reproduce a bug and fix

Use when the task is "there's a bug at X, fix it".

## Contract

Copy `templates/self-test-bugfix.yaml`. `regression_test_must_exist: true` is non-negotiable.

## Steps

1. **Understand the report**
   - What input triggered the wrong behavior?
   - What was the wrong output? What is the correct output?
   - If not stated, ask before proceeding (`references/human-escalation.md` #5).

2. **Isolate the failing input**
   - Smallest input that triggers the bug. Not a screenshot; a payload / call.
   - If multi-step, capture the sequence.

3. **Write the failing test FIRST**
   - Add a test that expresses the correct behavior and fails on today's code.
   - `test_run { type: "unit" (or "api"), command: "<test cmd filtered to new test>" }`.
   - The result must be FAIL. If it passes, your test is wrong — fix it before fixing the code.
   - Record this failure in the run log; the report cites it as evidence the bug was reproduced.

4. **Diagnose**
   - Read the failing code.
   - Form a hypothesis (see `templates/failure-analysis.md`).
   - Distinguish between: wrong operator, missing null check, off-by-one, mishandled edge case, wrong data type, race.

5. **Fix minimally**
   - Change only what is necessary to move the assertion from red to green.
   - No opportunistic refactors (see `references/scope-discipline.md`).

6. **Rerun the failing test**
   - Must PASS. If not, back to step 4.

7. **Adversarial around the fix**
   - Off-by-one neighbors (boundary + 1, boundary − 1).
   - Empty / null / max variants.
   - Concurrency if relevant.

8. **Regression suite**
   - Full suite that CI runs. Green.

9. **Report**
   - Cite: (a) the failing-before test file:line, (b) the fix commit / file:line, (c) regression suite green.

## Gotchas

- Fix that only satisfies the exact test but leaves neighbors broken — the fix is too narrow.
- Fix that loosens the assertion instead of correcting the code — see `references/anti-patterns.md` #1.
- Fix that succeeds because of retry logic elsewhere — check for silent recovery masking the bug.
