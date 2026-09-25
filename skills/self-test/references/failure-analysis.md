# Failure Analysis

A failing test is data. Read it before touching code.

## Loop

```
RUN
 ↓ FAIL?
 ├── NO → next level
 └── YES
     ↓
   read the evidence (stdout, stderr, screenshot, response body)
     ↓
   classify: code bug | test bug | env issue | flake
     ↓
   fix the actual root cause (not the symptom)
     ↓
   rerun the failing test alone (fast feedback)
     ↓
   rerun regression suite (broad safety)
```

## Root-cause discipline

- Off-by-one, wrong operator (`<` vs `<=`), null-dereference — code bug, fix the code.
- Assertion wrong / stale fixture — test bug, fix the test AND note why in the PR.
- Missing service, wrong port, missing env — env issue, fix the setup; don't skip the test.
- Different result every run — flake, reproduce twice before "fixing." Add seeded state; if still flaky, quarantine and file an issue.

## Anti-patterns

- Retrying identical failures until "it works."
- Loosening assertions to make red go green.
- Deleting the test because it's inconvenient.
- Adding `try / catch` that swallows the failure.
