# Regression Testing

A change is only safe once the tests around it — not just for it — still pass.

## Scope

- Files/modules importing the changed code (grep for symbol).
- Tests in the same package/directory.
- End-to-end journeys that transit the changed code.

## Practice

1. Run the targeted test first (fast, focused feedback).
2. On green, run the module-level suite.
3. On green, run the full suite (or the CI-equivalent selection).
4. If a previously-passing test now fails, treat it as a regression before assuming a flake — reproduce twice.

## Reporting

If any regression test was skipped for time, mark it `NOT_RUN` in the report — do not omit it.
