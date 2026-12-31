import type Gio from 'gi://Gio';

import {requestCodex} from './client.js';
import {parseCodexUsage, type CodexUsage} from './usage-reply.js';

/** The Remote Control status, such as `connected`, or `unavailable` without a daemon. */
export async function readCodexStatus(cancellable: Gio.Cancellable | null): Promise<string> {
  const reply = await requestCodex('remoteControl/status/read', cancellable);
  return (reply as {status?: string} | null)?.status ?? 'unavailable';
}

export async function readCodexUsage(cancellable: Gio.Cancellable | null): Promise<CodexUsage> {
  return parseCodexUsage(await requestCodex('account/rateLimits/read', cancellable));
}
