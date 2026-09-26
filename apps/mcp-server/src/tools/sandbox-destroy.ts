import { z } from "zod";
import { destroySandbox, getSandbox } from "../runtime/sandbox.js";
import { stopProcess, type ManagedProcess } from "../execution/process-manager.js";
import { destroyContainer } from "../runtime/docker-runtime.js";

export const SandboxDestroyInputSchema = z.object({ sandbox_id: z.string() });
export type SandboxDestroyInput = z.infer<typeof SandboxDestroyInputSchema>;

export async function sandboxDestroy(input: SandboxDestroyInput) {
  const sb = getSandbox(input.sandbox_id);
  for (const [pid] of sb.processes) {
    try {
      await stopProcess(sb, pid);
    } catch {
      /* ignore */
    }
  }
  for (const [_sid, svc] of sb.services) {
    const proc = svc as ManagedProcess | undefined;
    if (proc?.child && !proc.child.killed) {
      try {
        proc.child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }
  }
  if (sb.spec.runtime === "docker") {
    destroyContainer(sb);
  }
  await destroySandbox(input.sandbox_id);
  return { sandbox_id: input.sandbox_id, status: "destroyed" };
}
