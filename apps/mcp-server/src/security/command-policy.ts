const DENY_PATTERNS: RegExp[] = [
  /\brm\s+-rf?\s+\/(?!tmp|var\/tmp)/i,
  /:\(\)\s*\{\s*:\s*\|\s*:&\s*\};:/,
  /\bmkfs\b/i,
  /\bdd\s+.*of=\/dev\//i,
  /\b(shutdown|reboot|halt|poweroff)\b/i,
  /\bchown\s+.*\/(etc|root|usr|bin)\b/i,
  /\b(curl|wget)\s+.+\|\s*(sh|bash|zsh)\b/i,
  /\bsudo\b/i,
  /\bsu\s+-\b/i,
  />\s*\/dev\/sd[a-z]/i,
];

const SECRET_PATH_PATTERNS: RegExp[] = [
  /~\/\.ssh\b/,
  /\/\.aws\/credentials/,
  /\/\.gcloud\//,
  /\/\.kube\/config/,
  /\.env(\.[a-z]+)?$/,
];

export interface PolicyDecision {
  allowed: boolean;
  reason?: string;
}

export function checkCommand(command: string): PolicyDecision {
  for (const p of DENY_PATTERNS) {
    if (p.test(command)) {
      return { allowed: false, reason: `command matches denied pattern ${p}` };
    }
  }
  for (const p of SECRET_PATH_PATTERNS) {
    if (p.test(command)) {
      return { allowed: false, reason: `command references sensitive path ${p}` };
    }
  }
  return { allowed: true };
}

const PROD_INDICATORS: RegExp[] = [
  /\bprod(uction)?\b/i,
  /\bprd\b/i,
  /\bami-prod\b/i,
];

export function checkProductionUrl(url: string): PolicyDecision {
  for (const p of PROD_INDICATORS) {
    if (p.test(url)) {
      return { allowed: false, reason: `URL looks like production: ${url}` };
    }
  }
  return { allowed: true };
}
