import { z } from "zod";
import path from "node:path";
import { getSandbox } from "../runtime/sandbox.js";
import { saveArtifact } from "../execution/artifact-manager.js";
import type { Artifact } from "../testing/test-result.js";

export const BrowserStepSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("goto"), url: z.string() }),
  z.object({ action: z.literal("click"), selector: z.string() }),
  z.object({ action: z.literal("fill"), selector: z.string(), value: z.string() }),
  z.object({ action: z.literal("select"), selector: z.string(), value: z.string() }),
  z.object({ action: z.literal("wait_for"), selector: z.string(), timeout_ms: z.number().int().positive().optional() }),
  z.object({ action: z.literal("assert_visible"), selector: z.string() }),
  z.object({ action: z.literal("assert_text"), selector: z.string(), value: z.string() }),
  z.object({ action: z.literal("assert_url"), value: z.string() }),
  z.object({ action: z.literal("screenshot"), name: z.string().optional() }),
]);

export const BrowserRunInputSchema = z.object({
  sandbox_id: z.string(),
  base_url: z.string().url().optional(),
  steps: z.array(BrowserStepSchema).min(1),
  headless: z.boolean().default(true),
  timeout_ms: z.number().int().positive().default(30_000),
  trace: z.boolean().default(false),
});

export type BrowserRunInput = z.infer<typeof BrowserRunInputSchema>;

interface StepResult {
  index: number;
  action: string;
  status: "passed" | "failed";
  message?: string;
  screenshot?: Artifact;
}

export async function browserRun(input: BrowserRunInput) {
  const sb = getSandbox(input.sandbox_id);
  let chromium: typeof import("playwright").chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch (err) {
    return {
      status: "not_run" as const,
      reason: `playwright not installed: ${err instanceof Error ? err.message : String(err)}`,
      steps: [] as StepResult[],
      artifacts: [] as Artifact[],
    };
  }

  const browser = await chromium.launch({ headless: input.headless });
  const context = await browser.newContext({ baseURL: input.base_url });
  if (input.trace) {
    await context.tracing.start({ screenshots: true, snapshots: true });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(input.timeout_ms);

  const console_messages: string[] = [];
  page.on("console", (msg) => console_messages.push(`[${msg.type()}] ${msg.text()}`));
  const network_errors: string[] = [];
  page.on("requestfailed", (req) => network_errors.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText}`));

  const artifacts: Artifact[] = [];
  const results: StepResult[] = [];
  let overallStatus: "passed" | "failed" = "passed";
  let failureUrl: string | undefined;

  for (let i = 0; i < input.steps.length; i++) {
    const step = input.steps[i]!;
    try {
      switch (step.action) {
        case "goto":
          await page.goto(step.url);
          break;
        case "click":
          await page.click(step.selector);
          break;
        case "fill":
          await page.fill(step.selector, step.value);
          break;
        case "select":
          await page.selectOption(step.selector, step.value);
          break;
        case "wait_for":
          await page.waitForSelector(step.selector, { timeout: step.timeout_ms ?? input.timeout_ms });
          break;
        case "assert_visible": {
          const el = await page.waitForSelector(step.selector, { state: "visible" });
          if (!el) throw new Error(`not visible: ${step.selector}`);
          break;
        }
        case "assert_text": {
          const text = await page.locator(step.selector).innerText();
          if (!text.includes(step.value)) throw new Error(`text mismatch: got "${text}", expected "${step.value}"`);
          break;
        }
        case "assert_url": {
          const cur = page.url();
          if (!cur.includes(step.value)) throw new Error(`url mismatch: ${cur} does not include ${step.value}`);
          break;
        }
        case "screenshot": {
          const buf = await page.screenshot({ fullPage: true });
          const art = await saveArtifact(sb, `screenshot-${step.name ?? `step-${i}`}.png`, buf, "image/png");
          artifacts.push(art);
          results.push({ index: i, action: step.action, status: "passed", screenshot: art });
          continue;
        }
      }
      results.push({ index: i, action: step.action, status: "passed" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      overallStatus = "failed";
      failureUrl = page.url();
      const buf = await page.screenshot({ fullPage: true }).catch(() => null);
      let art: Artifact | undefined;
      if (buf) {
        art = await saveArtifact(sb, `failure-step-${i}.png`, buf, "image/png");
        artifacts.push(art);
      }
      results.push({ index: i, action: step.action, status: "failed", message, screenshot: art });
      break;
    }
  }

  if (input.trace) {
    const tracePath = path.join(sb.spec.artifactsDir, `trace-${Date.now()}.zip`);
    await context.tracing.stop({ path: tracePath });
    artifacts.push({ name: path.basename(tracePath), path: tracePath, contentType: "application/zip" });
  }

  await context.close();
  await browser.close();

  return {
    status: overallStatus,
    steps: results,
    artifacts,
    console_messages: console_messages.slice(-100),
    network_errors,
    failure_url: overallStatus === "failed" ? failureUrl : undefined,
  };
}
