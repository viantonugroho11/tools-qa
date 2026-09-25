# Playbook — Upgrade a dependency

Use when the task is "bump `lib X` from `A` to `B`".

## Pre-work

- Semver: major | minor | patch. Major = expect breaking changes; read release notes.
- Read the release notes / CHANGELOG for the version range.
- Search the codebase for the deprecated APIs mentioned in the notes.

## Steps

1. **Baseline green**
   - `test_run` the full CI-equivalent suite BEFORE any change. Must be green. If it isn't, fix that first — you cannot distinguish upgrade breakage from pre-existing failures.

2. **Bump**
   - Package manager command per the repo: `pnpm up lib@B`, `go get lib@B`, `pip install "lib==B"`.
   - Commit the lockfile change on its own.

3. **Typecheck**
   - `command_run { command: "<typecheck>" }`. This surfaces breaking changes in typed languages instantly.

4. **Fix breakages**
   - Every compilation / import error → find the migration path in the release notes.
   - Prefer the officially-suggested migration; do not invent workarounds.

5. **Test at each level**
   - Unit → integration → api → e2e. Do not skip levels.

6. **Deprecation warnings**
   - `command_run { command: "<test cmd 2>&1" }` and grep for `DeprecationWarning`. Each one is a future breakage.
   - Fix warnings emitted by your own code paths; note (don't fix) warnings from transitive deps.

7. **Runtime smoke**
   - `program_run` the app. Hit `/health`, hit one representative endpoint. Confirm no startup crash.

8. **Regression**
   - Full suite. Compare to baseline: same number of tests passing.

9. **Report**
   - Old version → new version.
   - Breaking changes encountered + how they were resolved.
   - Deprecation warnings that remain.

## Gotchas

- Transitive dep pulled a breaking change with a minor bump upstream — check the whole lockfile diff, not just the direct dep.
- Type-only breakages hide at runtime; typecheck is your safety net.
- Peer dep mismatch (`react` version pinned by another lib) — often the real work.
- Node/Python version bumps required by the new lib — separate task; escalate.
