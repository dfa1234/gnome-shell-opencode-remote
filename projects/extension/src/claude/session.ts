import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {readText} from '../shared/files.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const SESSION_FILE = /^\d+\.json$/;
const BATCH_SIZE = 32;

/** The part of `~/.claude/sessions/<pid>.json` that is read here. */
interface ClaudeSession {
  readonly pid?: number;
  readonly procStart?: string | number;
  readonly bridgeSessionId?: string;
}

/** Whether a Claude Code session with a remote bridge is running on this computer. */
export async function hasRemoteSession(cancellable: Gio.Cancellable | null): Promise<boolean> {
  const directory = Gio.File.new_for_path(
    GLib.build_filenamev([GLib.get_home_dir(), '.claude', 'sessions']),
  );
  let entries: Gio.FileEnumerator | null = null;
  try {
    entries = await directory.enumerate_children_async(
      'standard::name',
      Gio.FileQueryInfoFlags.NONE,
      GLib.PRIORITY_DEFAULT,
      cancellable,
    );
    while (true) {
      const batch = await entries.next_files_async(BATCH_SIZE, GLib.PRIORITY_DEFAULT, cancellable);
      if (!batch.length) return false;

      const files = batch
        .map((info) => info.get_name())
        .filter((name) => SESSION_FILE.test(name))
        .map((name) => directory.get_child(name));
      const live = await Promise.all(files.map((file) => isLiveBridge(file, cancellable)));
      if (live.includes(true)) return true;
    }
  } catch {
    return false;
  } finally {
    entries?.close(null);
  }
}

async function isLiveBridge(file: Gio.File, cancellable: Gio.Cancellable | null): Promise<boolean> {
  try {
    const session = JSON.parse(await readText(file, cancellable)) as ClaudeSession;
    if (!session.bridgeSessionId || file.get_basename() !== `${session.pid}.json`) return false;

    // Match the process start time too, since Linux can reuse a PID.
    const stat = await readText(Gio.File.new_for_path(`/proc/${session.pid}/stat`), cancellable);
    return processStartTime(stat) === String(session.procStart);
  } catch {
    return false;
  }
}

/** Field 22 of /proc/<pid>/stat, counted after the command name, which can hold spaces. */
function processStartTime(stat: string): string | undefined {
  return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}
