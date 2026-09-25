# Anti-patterns

Things the agent MUST NOT do. Each entry names the pattern, why it's bad, and the correct alternative.

## 1. Deleting or weakening a failing test

Symptom: A test fails. The agent removes it, comments it out, or changes the assertion so the actual output passes.

Why bad: The failure was information. Weakening it hides the bug.

Correct: Read the failure, find the real cause, fix the code (or fix the test only if the test itself is wrong AND note why in the report).

## 2. Retry loop with no change

Symptom: `test_run` fails. Agent immediately calls `test_run` again with the same command. Repeats.

Why bad: Same input, same failure. Zero information gained. Wastes wall-clock. Masks flakes if it eventually passes.

Correct: Read evidence, form a hypothesis, change something (code or environment), then rerun once. See [nondeterminism.md](nondeterminism.md) for flake handling.

## 3. Catch-and-swallow error handling in the code fix

Symptom: A test fails because a function throws. Agent wraps the call in `try / catch` returning `null`.

Why bad: The exception was a signal. Swallowing it lets the same bug surface later, further from the cause.

Correct: Fix the reason the function threw. Add a `try / catch` only if the exception is expected (external API failure) AND you're handling it meaningfully (retry, degrade, log-and-propagate).

## 4. Mocking the thing under test

Symptom: The test mocks the module it's supposed to verify.

Why bad: You're proving the mock works, not the code.

Correct: Mock the dependencies of the thing under test, never the thing itself.

## 5. Snapshot on volatile output

Symptom: Snapshot test on output containing timestamps, uuids, or floating-point epsilons.

Why bad: Every run diffs. Team blindly updates the snapshot. Real regressions get lost in noise.

Correct: Normalize volatile fields before snapshotting, or assert the stable shape via `json_path` / `json_schema`.

## 6. Skipping regression to save time

Symptom: Change touches shared code. Agent runs only the immediate test suite. Reports PASS.

Why bad: Callers may have broken; you didn't check.

Correct: Run tests for the importers. If time is short, mark them `NOT_RUN` in the report and surface it — do NOT hide.

## 7. Rerunning after a "flaky" failure and calling it PASS

Symptom: Run 1 fails, run 2 passes. Report says PASS.

Why bad: A test that fails sometimes is not a passing test. It's a flake, and flakes hide real bugs.

Correct: Report both runs. If flake is confirmed, flag it explicitly. See [nondeterminism.md](nondeterminism.md).

## 8. Rounding NOT_RUN up to PASS

Symptom: E2E didn't run because Chromium is missing. Agent reports "e2e passed" or "all tests passed".

Why bad: The user is lied to.

Correct: `E2E NOT_RUN — reason: Chromium not installed. Final status PARTIALLY_VERIFIED.` Then, if the user wants, offer to install.

## 9. Inventing test infrastructure

Symptom: Repo uses Jest. Agent installs Vitest.

Why bad: Two frameworks, duplicated config, drift, PR churn.

Correct: Use what the repo already uses. If it's genuinely inadequate, propose the change; don't just do it.

## 10. Reading a fix from an error message without reading the code

Symptom: Test says "expected 5 got 4". Agent changes the expected value to 4.

Why bad: The test was probably right. The code produced the wrong value.

Correct: Open the code, understand why it produced 4, decide whether 4 or 5 is correct behavior, fix accordingly.

## 11. Blind test-count optimism

Symptom: "42 tests passed" in the report, but the run only executed 3 files because a glob was wrong.

Why bad: 42 unrelated tests passed. The change is unverified.

Correct: Assert the test files that actually ran are the ones you targeted. Frameworks' `--reporter=verbose` or `--listTests` helps.

## 12. Claiming PASS with UNKNOWN evidence

Symptom: `command_run` output was truncated. Agent assumes success because no error appeared in the visible tail.

Why bad: The failure line may have been truncated.

Correct: Rerun with a higher output cap, or narrower filter. UNKNOWN is not PASS.
