import type Gio from 'gi://Gio';
import type Soup from 'gi://Soup?version=3.0';

import {hasRemoteSession} from '../claude/session.js';
import {readCodexStatus} from '../codex/codex.js';
import {probeOpenCode} from '../opencode/probe.js';
import type {RemoteStatus} from './status.js';

/** Checks the three remote accesses at once. */
export async function readRemoteStatus(
  session: Soup.Session,
  cancellable: Gio.Cancellable | null,
): Promise<RemoteStatus> {
  const [openCode, codex, claude] = await Promise.all([
    probeOpenCode(session, cancellable),
    readCodexStatus(cancellable),
    hasRemoteSession(cancellable),
  ]);
  return {openCode, codex, claude};
}
