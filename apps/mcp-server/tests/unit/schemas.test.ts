import { describe, it, expect } from "vitest";
import { CommandRunInputSchema } from "../../src/tools/command-run.js";
import { HttpRequestInputSchema } from "../../src/tools/http-request.js";
import { BrowserRunInputSchema } from "../../src/tools/browser-run.js";
import { zodToJsonSchema } from "../../src/zod-to-json-schema.js";

describe("input schemas", () => {
  it("command_run rejects negative timeout", () => {
    const r = CommandRunInputSchema.safeParse({ sandbox_id: "x", command: "ls", timeout_seconds: -1 });
    expect(r.success).toBe(false);
  });
  it("http_request requires valid URL", () => {
    expect(HttpRequestInputSchema.safeParse({ sandbox_id: "x", method: "GET", url: "not-a-url" }).success).toBe(false);
  });
  it("browser_run needs at least one step", () => {
    expect(BrowserRunInputSchema.safeParse({ sandbox_id: "x", steps: [] }).success).toBe(false);
  });
  it("zodToJsonSchema produces object schema", () => {
    const j = zodToJsonSchema(CommandRunInputSchema);
    expect(j.type).toBe("object");
    expect((j.properties as Record<string, unknown>).command).toBeDefined();
  });
});
