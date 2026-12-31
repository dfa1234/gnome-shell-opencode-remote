export interface Credits {
  readonly used: number;
  /** Date of the next billing cycle. */
  readonly reset: string | null;
}

/** A reading that failed carries the text to show in the menu. */
export type CreditsReading = Credits | {readonly error: string};

export interface ThresholdAlert {
  /** Identifies the cycle and the threshold, so that each pair alerts once. */
  readonly key: string;
  readonly used: number;
  readonly threshold: number;
}

interface CopilotUser {
  readonly quota_snapshots?: {readonly premium_interactions?: {readonly credits_used?: number}};
  readonly quota_reset_date?: string;
}

/** Reads GitHub's answer. The snapshot kept its name from the premium requests era. */
export function parseCredits(text: string): Credits {
  const user = JSON.parse(text) as CopilotUser;
  const used = user.quota_snapshots?.premium_interactions?.credits_used;
  if (typeof used !== 'number') throw new Error('no credit count in the answer');
  return {used, reset: user.quota_reset_date ?? null};
}

/** The alert to show, or null when there is none or it was already shown. */
export function thresholdAlert(
  reading: CreditsReading | null,
  threshold: number,
  alertedKey: string,
): ThresholdAlert | null {
  if (!reading || 'error' in reading || threshold <= 0 || reading.used < threshold) return null;
  const key = `${reading.reset}:${threshold}`;
  return key === alertedKey ? null : {key, used: reading.used, threshold};
}
