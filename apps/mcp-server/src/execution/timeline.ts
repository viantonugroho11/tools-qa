import fs from "node:fs";
import path from "node:path";
import type { Sandbox, TimelineEvent } from "../runtime/sandbox.js";

const MAX_EVENTS = 5_000;

/**
 * Append a structured, monotonically ordered event to the sandbox timeline.
 * Mirrored to `<artifacts>/timeline.jsonl` so it survives the MCP process.
 */
export function record(sb: Sandbox, kind: string, data?: Record<string, unknown>): TimelineEvent {
  const ev: TimelineEvent = {
    seq: sb.timeline.length + 1,
    ts: new Date().toISOString(),
    t_ms: Math.round((performance.now() - sb.createdAtMono) * 1000) / 1000,
    kind,
    data,
  };
  if (sb.timeline.length < MAX_EVENTS) sb.timeline.push(ev);
  try {
    fs.appendFileSync(path.join(sb.spec.artifactsDir, "timeline.jsonl"), JSON.stringify(ev) + "\n");
  } catch {
    /* timeline mirror is best-effort */
  }
  return ev;
}

export function getTimeline(sb: Sandbox, opts: { kinds?: string[]; since_seq?: number } = {}): TimelineEvent[] {
  return sb.timeline.filter(
    (e) => (opts.since_seq === undefined || e.seq > opts.since_seq) && (!opts.kinds || opts.kinds.includes(e.kind)),
  );
}
