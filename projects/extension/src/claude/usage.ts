import type Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {runCommand} from '../shared/command.js';
import {parseClaudeUsage, type ClaudeUsage} from './usage-output.js';

const TIMEOUT_SECONDS = 30;
const USAGE_ARGUMENTS = [
  '--safe-mode',
  '--no-chrome',
  '--no-session-persistence',
  '-p',
  '/usage',
  '--tools',
  '',
];

export async function readClaudeUsage(cancellable: Gio.Cancellable | null): Promise<ClaudeUsage> {
  const claude = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'bin', 'claude']);
  const {succeeded, stdout} = await runCommand(
    [claude, ...USAGE_ARGUMENTS],
    TIMEOUT_SECONDS,
    cancellable,
  );
  if (!succeeded) throw new Error('Claude usage command failed or timed out');
  return parseClaudeUsage(stdout);
}
