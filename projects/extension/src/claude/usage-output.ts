export interface ClaudeUsage {
  /** Percentage of the five-hour session limit. */
  readonly used: number;
  /** Percentage of the weekly limit shared by all models. */
  readonly weeklyUsed: number;
  /** When the session limit resets, as Claude writes it. */
  readonly reset: string;
}

const STALE = /showing last.known usage|usage request failed|rate limited until/i;
const SESSION = /^Current session:\s*(\d+(?:\.\d+)?)% used[^\n]*?resets\s+([^\n]+)/im;
const WEEK = /^Current week \(all models\):\s*(\d+(?:\.\d+)?)% used/im;

/** Reads the text printed by `claude -p /usage`. */
export function parseClaudeUsage(output: string): ClaudeUsage {
  if (STALE.test(output)) throw new Error('Claude returned stale or unavailable usage');

  const session = SESSION.exec(output);
  const week = WEEK.exec(output);
  if (!session || !week) throw new Error('Claude usage output is missing limits');

  const used = Number(session[1]);
  const weeklyUsed = Number(week[1]);
  if (used > 100 || weeklyUsed > 100) throw new Error('Claude returned invalid usage percentages');
  return {used, weeklyUsed, reset: session[2].trim()};
}

export const isClaudeAvailable = ({used, weeklyUsed}: ClaudeUsage) =>
  used < 100 && weeklyUsed < 100;
