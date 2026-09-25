export interface ResourceLimits {
  cpuCores?: number;
  memoryMb?: number;
  diskMb?: number;
  maxProcesses?: number;
  timeoutSeconds?: number;
  networkTimeoutMs?: number;
}

export const DEFAULT_LIMITS: Required<ResourceLimits> = {
  cpuCores: 2,
  memoryMb: 2048,
  diskMb: 4096,
  maxProcesses: 64,
  timeoutSeconds: 300,
  networkTimeoutMs: 30_000,
};

export function mergeLimits(override?: ResourceLimits): Required<ResourceLimits> {
  return { ...DEFAULT_LIMITS, ...(override ?? {}) };
}
