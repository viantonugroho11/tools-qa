import { z } from "zod";
import { fetch } from "undici";
import { checkProductionUrl } from "../security/command-policy.js";
import { evaluateHost } from "../security/network-policy.js";
import { getSandbox } from "../runtime/sandbox.js";

export const HttpRequestInputSchema = z.object({
  sandbox_id: z.string(),
  method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
  url: z.string().url(),
  headers: z.record(z.string()).optional(),
  body: z.union([z.string(), z.record(z.unknown()), z.array(z.unknown())]).optional(),
  timeout_ms: z.number().int().positive().optional(),
});

export type HttpRequestInput = z.infer<typeof HttpRequestInputSchema>;

export async function httpRequest(input: HttpRequestInput) {
  const sb = getSandbox(input.sandbox_id);
  const prod = checkProductionUrl(input.url);
  if (!prod.allowed) return { error: prod.reason, blocked: true };
  const url = new URL(input.url);
  const hostCheck = evaluateHost(url.hostname, sb.spec.network);
  if (!hostCheck.allowed) return { error: hostCheck.reason, blocked: true };

  const controller = new AbortController();
  const timeoutMs = input.timeout_ms ?? sb.spec.limits.networkTimeoutMs;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const body =
      input.body === undefined
        ? undefined
        : typeof input.body === "string"
          ? input.body
          : JSON.stringify(input.body);
    const headers: Record<string, string> = { ...(input.headers ?? {}) };
    if (typeof input.body === "object" && input.body !== null && !("content-type" in headers)) {
      headers["content-type"] = "application/json";
    }
    const res = await fetch(input.url, {
      method: input.method,
      headers,
      body: input.method === "GET" || input.method === "HEAD" ? undefined : body,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: unknown = undefined;
    try {
      json = JSON.parse(text);
    } catch {
      /* not json */
    }
    return {
      status: res.status,
      ok: res.ok,
      headers: Object.fromEntries(res.headers.entries()),
      body: json ?? text,
      duration_ms: Date.now() - started,
      request: { method: input.method, url: input.url },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : String(err),
      duration_ms: Date.now() - started,
      request: { method: input.method, url: input.url },
    };
  } finally {
    clearTimeout(timer);
  }
}
