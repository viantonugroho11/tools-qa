import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../src/config/config.js";
import { sandboxCreate } from "../../src/tools/sandbox-create.js";
import { sandboxDestroy } from "../../src/tools/sandbox-destroy.js";
import { programRun, programStop } from "../../src/tools/program-run.js";
import { browserRun } from "../../src/tools/browser-run.js";
import { prerequisite } from "../helpers.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
const webDir = path.join(repoRoot, "examples/web-app");
const cfg = loadConfig();

let sandboxId: string;
let processId: string;
const port = 4700 + Math.floor(Math.random() * 100);

beforeAll(async () => {
  const sb = await sandboxCreate({ workspace: webDir }, cfg);
  sandboxId = sb.sandbox_id;
  const p = await programRun({
    sandbox_id: sandboxId,
    command: `PORT=${port} node server.js`,
    healthcheck: `http://localhost:${port}/health`,
    timeout_seconds: 20,
  });
  processId = p.process_id;
}, 30_000);

afterAll(async () => {
  if (processId) await programStop({ sandbox_id: sandboxId, process_id: processId });
  if (sandboxId) await sandboxDestroy({ sandbox_id: sandboxId });
});

describe("web-app login journey (real Playwright)", () => {
  it("logs in and reaches the dashboard", async () => {
    const r = await browserRun({
      sandbox_id: sandboxId,
      base_url: `http://localhost:${port}`,
      headless: true,
      timeout_ms: 15_000,
      trace: false,
      steps: [
        { action: "goto", url: "/login" },
        { action: "assert_visible", selector: "[data-testid=login-title]" },
        { action: "fill", selector: "#email", value: "test@example.com" },
        { action: "fill", selector: "#password", value: "test-password" },
        { action: "click", selector: "button[type=submit]" },
        { action: "wait_for", selector: "[data-testid=dashboard]" },
        { action: "assert_visible", selector: "[data-testid=dashboard]" },
        { action: "screenshot", name: "dashboard" },
      ],
    });
    if (r.status === "not_run") {
      prerequisite("BROWSER", false);
      console.warn(`browser e2e not_run: ${r.reason}`);
      expect(r.status).toBe("not_run");
      return;
    }
    expect(r.status).toBe("passed");
    expect(r.artifacts.some((a) => a.name.includes("dashboard"))).toBe(true);
  }, 40_000);

  it("rejects wrong password", async () => {
    const r = await browserRun({
      sandbox_id: sandboxId,
      base_url: `http://localhost:${port}`,
      headless: true,
      timeout_ms: 15_000,
      steps: [
        { action: "goto", url: "/login" },
        { action: "fill", selector: "#email", value: "test@example.com" },
        { action: "fill", selector: "#password", value: "wrong" },
        { action: "click", selector: "button[type=submit]" },
        { action: "assert_visible", selector: "[data-testid=login-error]" },
      ],
    });
    if (r.status === "not_run") {
      prerequisite("BROWSER", false);
      expect(r.status).toBe("not_run");
      return;
    }
    expect(r.status).toBe("passed");
  }, 40_000);
});
