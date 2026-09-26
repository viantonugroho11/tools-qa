import { describe, it, expect, afterAll } from "vitest";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../../src/config/config.js";
import { sandboxCreate } from "../../src/tools/sandbox-create.js";
import { sandboxDestroy } from "../../src/tools/sandbox-destroy.js";
import { commandRun } from "../../src/tools/command-run.js";
import { dockerAvailable } from "../../src/runtime/docker-runtime.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
const sampleDir = path.join(repoRoot, "examples/node-service");
const cfg = loadConfig();
const hasDocker = dockerAvailable();

let sandboxId: string | undefined;

afterAll(async () => {
  if (sandboxId) await sandboxDestroy({ sandbox_id: sandboxId });
});

describe("docker runtime availability guard", () => {
  it("sandbox_create with runtime=docker fails clearly when daemon is down", async () => {
    if (hasDocker) {
      expect(hasDocker).toBe(true);
      return;
    }
    await expect(sandboxCreate({ workspace: sampleDir, runtime: "docker" }, cfg)).rejects.toThrow(
      /docker daemon is unavailable/,
    );
  });
});

describe.runIf(hasDocker)("docker runtime real isolation", () => {
  it("runs a command inside the container with a different hostname than host", async () => {
    const sb = await sandboxCreate({ workspace: sampleDir, runtime: "docker" }, cfg);
    sandboxId = sb.sandbox_id;
    const r = await commandRun({ sandbox_id: sb.sandbox_id, command: "hostname" });
    expect(r.status).toBe("passed");
    expect(r.stdout.trim()).not.toBe(os.hostname());
  }, 120_000);
});
