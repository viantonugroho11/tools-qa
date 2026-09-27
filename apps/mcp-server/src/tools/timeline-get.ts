import { z } from "zod";
import { getSandbox } from "../runtime/sandbox.js";
import { getTimeline } from "../execution/timeline.js";

export const TimelineGetInputSchema = z.object({
  sandbox_id: z.string(),
  kinds: z.array(z.string()).optional().describe("filter, e.g. ['http_request','http_response']"),
  since_seq: z.number().int().nonnegative().optional(),
});
export type TimelineGetInput = z.infer<typeof TimelineGetInputSchema>;

export function timelineGet(input: TimelineGetInput) {
  const sb = getSandbox(input.sandbox_id);
  const events = getTimeline(sb, { kinds: input.kinds, since_seq: input.since_seq });
  return { sandbox_id: sb.id, count: events.length, events };
}
