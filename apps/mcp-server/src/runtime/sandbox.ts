import { randomBytes } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import type { NetworkPolicy } from "../security/network-policy.js";
import { mergeLimits, type ResourceLimits } from "./resource-limits.js";

export interface SandboxSpec {
  workspace: string;
  runtime: "process" | "docker";
  network: NetworkPolicy;
  limits: Required<ResourceLimits>;
  artifactsDir: string;
}

export interface Sandbox {
  id: string;
  spec: SandboxSpec;
  createdAt: number;
  processes: Map<string, unknown>;
  services: Map<string, unknown>;
  destroyed: boolean;
}

const registry = new Map<string, Sandbox>();

export function newSandboxId(): string {
  return `sb_${randomBytes(6).toString("hex")}`;
}

export async function createSandbox(spec: SandboxSpec): Promise<Sandbox> {
  const id = newSandboxId();
  const artifactsDir = path.resolve(spec.workspace, spec.artifactsDir, id);
  await fs.mkdir(artifactsDir, { recursive: true });
  const sb: Sandbox = {
    id,
    spec: { ...spec, artifactsDir, limits: mergeLimits(spec.limits) },
    createdAt: Date.now(),
    processes: new Map(),
    services: new Map(),
    destroyed: false,
  };
  registry.set(id, sb);
  return sb;
}

export function getSandbox(id: string): Sandbox {
  const sb = registry.get(id);
  if (!sb) throw new Error(`sandbox not found: ${id}`);
  if (sb.destroyed) throw new Error(`sandbox destroyed: ${id}`);
  return sb;
}

export async function destroySandbox(id: string): Promise<void> {
  const sb = registry.get(id);
  if (!sb) return;
  sb.destroyed = true;
  registry.delete(id);
}

export function listSandboxes(): Sandbox[] {
  return [...registry.values()];
}
