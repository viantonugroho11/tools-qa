import { z } from "zod";
import { destroySandbox, getSandbox } from "../runtime/sandbox.js";
import { stopProcess } from "../execution/process-manager.js";
import { destroyContainer } from "../runtime/docker-runtime.js";
import { serviceStop } from "./service-start.js";
import { record } from "../execution/timeline.js";

export const SandboxDestroyInputSchema = z.object({ sandbox_id: z.string() });
export type SandboxDestroyInput = z.infer<typeof SandboxDestroyInputSchema>;

export async function sandboxDestroy(input: SandboxDestroyInput) {
  const sb = getSandbox(input.sandbox_id);
  for (const name of [...sb.services.keys()]) {
    await serviceStop({ sandbox_id: sb.id, name }).catch(() => undefined);
  }
  for (const [pid] of sb.processes) {
    await stopProcess(sb, pid).catch(() => undefined);
  }
  if (sb.spec.runtime === "docker") {
    destroyContainer(sb);
  }
  const denials = sb.proxy?.denials.length ?? 0;
  if (sb.proxy) await sb.proxy.close().catch(() => undefined);
  record(sb, "sandbox_destroyed", { egress_denials: denials });
  await destroySandbox(input.sandbox_id);
  return { sandbox_id: input.sandbox_id, status: "destroyed", egress_denials: denials };
}
