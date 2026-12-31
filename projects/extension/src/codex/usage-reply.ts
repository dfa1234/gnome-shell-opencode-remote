export interface CodexUsage {
  /** Percentage of the primary usage window. */
  readonly used: number;
  /** Unix time of the reset, when Codex gives it. */
  readonly reset: number | null;
  /** Whether included usage is allowed, or null when Codex does not say. */
  readonly allowed: boolean | null;
}

interface RateLimitsReply {
  readonly rateLimits?: {
    readonly primary?: {readonly usedPercent?: number; readonly resetsAt?: number};
  };
  readonly ordinaryUsageAllowed?: boolean;
}

/** Reads the result of `account/rateLimits/read`. */
export function parseCodexUsage(result: unknown): CodexUsage {
  const reply = result as RateLimitsReply | null;
  const {usedPercent: used, resetsAt} = reply?.rateLimits?.primary ?? {};
  if (!isPercentage(used)) throw new Error('Codex usage is unavailable');

  const allowed = reply?.ordinaryUsageAllowed;
  return {
    used,
    reset: Number.isSafeInteger(resetsAt) ? (resetsAt as number) : null,
    allowed: typeof allowed === 'boolean' ? allowed : null,
  };
}

const isPercentage = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 100;
