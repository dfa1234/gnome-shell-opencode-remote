// Every text shown in the menu and in the notifications.
import type {ClaudeUsage} from '../claude/usage-output.js';
import type {CodexUsage} from '../codex/usage-reply.js';
import type {CreditsReading, ThresholdAlert} from '../copilot/credits.js';
import type {OpenCodeState} from '../opencode/state.js';

export const TEXTS = {
  indicatorName: 'Remote access',
  notCheckedYet: 'Not checked yet',
  checkNow: 'Check now',
  startOpenCode: 'Start OpenCode',
  settings: 'Settings',
  claudeUsageChecking: 'Claude usage: Checking…',
  claudeUsageUnavailable: 'Claude usage: Unavailable',
  codexUsageChecking: 'Codex usage: Checking…',
  codexUsageUnavailable: 'Codex usage: Unavailable',
  notificationTitle: 'OpenCode Remote',
  claudeAvailableAgain:
    'Claude session and all-model weekly limits are no longer full. Model-specific limits may still apply.',
  codexAvailableAgain: 'Codex reports that included usage is available again.',
  thresholdTitle: 'Copilot monthly threshold reached',
} as const;

const OPENCODE_STATES: Record<OpenCodeState, string> = {
  checking: 'Checking…',
  reachable: 'Reachable from your phone',
  'no-tunnel': 'Running, but not reachable from outside',
  'not-configured': 'Running, but remote access is not set up',
  error: 'Check failed',
  stopped: 'Stopped',
};

export const openCodeText = (state: OpenCodeState) => `OpenCode: ${OPENCODE_STATES[state]}`;

export const codexRemoteText = (status: string) => `Codex Remote: ${status}`;

export function claudeRemoteText(active: boolean | null): string {
  if (active === null) return 'Claude Remote: Checking…';
  return `Claude Remote: ${active ? 'Session active' : 'No session detected'}`;
}

export const lastCheckText = (time: string) => `Last check at ${time}`;

export const claudeUsageText = ({used, weeklyUsed, reset}: ClaudeUsage) =>
  `Claude (5h): ${used}% used, resets ${reset} · weekly: ${weeklyUsed}%`;

/** The reset time comes formatted, in the time zone of the computer. */
export const codexUsageText = ({used}: CodexUsage, reset: string | null) =>
  `Codex: ${used}% used${reset ? `, resets ${reset}` : ''}`;

export function creditsText(reading: CreditsReading | null, threshold = 0): string {
  if (!reading) return 'Copilot: Checking…';
  if ('error' in reading) return `Copilot: ${reading.error}`;
  const limit = threshold > 0 ? ` / ${formatCount(threshold)}` : '';
  const reset = reading.reset ? `, resets ${reading.reset}` : '';
  return `Copilot: ${formatCount(reading.used)}${limit} AI credits${reset}`;
}

export const thresholdText = ({used, threshold}: ThresholdAlert) =>
  `${formatCount(used)} AI credits used. Your threshold is ${formatCount(threshold)} AI credits.`;

const formatCount = (count: number) => Math.round(count).toLocaleString('en-US');
