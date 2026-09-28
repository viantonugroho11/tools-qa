import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { featureOf, matchTests, scopeFromChanges } from "../../src/tools/scope-from-changes.js";
import { tmpWorkspace } from "../helpers.js";

describe("featureOf", () => {
  it("skips container directories and package roots", () => {
    expect(featureOf("src/features/manage-segmentation/list.tsx")).toBe("manage-segmentation");
    expect(featureOf("apps/web/src/features/rac/api.ts")).toBe("rac");
    expect(featureOf("internal/order/service.go")).toBe("order");
    expect(featureOf("src/index.ts")).toBeNull();
  });
});

describe("matchTests", () => {
  const tests = [
    "src/features/manage-segmentation/list.test.tsx",
    "src/features/manage-segmentation/__tests__/api.test.ts",
    "src/features/other/other.test.ts",
    "e2e/mm-2527-rac-segmentation.spec.ts",
    "e2e/login.spec.ts",
  ];
  it("finds co-located, same-feature, ticket-key and keyword tests only", () => {
    const m = matchTests(
      ["src/features/manage-segmentation/list.tsx", "src/features/manage-segmentation/api.ts"],
      tests,
      { ticketKey: "MM-2527", keywords: ["rac"] },
    );
    expect(m.get("src/features/manage-segmentation/list.test.tsx")).toEqual(["co-located", "same feature"]);
    expect(m.get("src/features/manage-segmentation/__tests__/api.test.ts")).toEqual(["co-located", "same feature"]);
    expect(m.get("e2e/mm-2527-rac-segmentation.spec.ts")).toEqual(["ticket key in path", "keyword in path"]);
    expect(m.has("src/features/other/other.test.ts")).toBe(false);
    expect(m.has("e2e/login.spec.ts")).toBe(false);
  });
  it("ignores keywords shorter than 3 chars", () => {
    expect(matchTests([], ["e2e/ab.spec.ts"], { keywords: ["ab"] }).size).toBe(0);
  });
});

describe("scopeFromChanges (git)", () => {
  it("scopes from the branch diff and emits commands", async () => {
    const ws = await tmpWorkspace();
    const g = (...a: string[]) => execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: ws });
    const write = async (p: string, c = "x") => {
      await fs.mkdir(path.dirname(path.join(ws, p)), { recursive: true });
      await fs.writeFile(path.join(ws, p), c);
    };
    await write("package.json", JSON.stringify({ devDependencies: { vitest: "1", "@playwright/test": "1" } }));
    await write("src/features/manage-segmentation/list.tsx");
    await write("src/features/manage-segmentation/list.test.tsx");
    await write("src/features/other/other.test.ts");
    await write("e2e/mm-2527-rac-segmentation.spec.ts");
    g("init", "-q", "-b", "main");
    g("add", ".");
    g("commit", "-q", "-m", "init");
    g("checkout", "-q", "-b", "feat/MM-2527");
    await write("src/features/manage-segmentation/list.tsx", "changed");
    g("commit", "-q", "-am", "feat: MM-2527");
    await write("src/features/manage-segmentation/new.ts", "untracked");

    const r = await scopeFromChanges({ workspace: ws, ticket_key: "MM-2527" });
    expect(r.base).toBe("main");
    expect(r.changed_files.map((c) => c.path)).toEqual([
      "src/features/manage-segmentation/list.tsx",
      "src/features/manage-segmentation/new.ts",
    ]);
    expect(r.features).toEqual(["manage-segmentation"]);
    expect(r.ui_touched).toBe(true);
    expect(r.suggested_tests.map((t) => [t.path, t.framework])).toEqual([
      ["e2e/mm-2527-rac-segmentation.spec.ts", "playwright"],
      ["src/features/manage-segmentation/list.test.tsx", "vitest"],
    ]);
    expect(r.suggested_commands).toContainEqual({
      level: "e2e",
      framework: "playwright",
      command: "pnpm playwright test e2e/mm-2527-rac-segmentation.spec.ts",
      parser: "playwright",
    });
  });
});
