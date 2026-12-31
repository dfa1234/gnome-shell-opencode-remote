import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

export interface CommandResult {
  readonly succeeded: boolean;
  readonly stdout: string;
}

/** Runs a program without a shell and kills it on timeout or cancellation. */
export async function runCommand(
  argv: string[],
  timeoutSeconds: number,
  cancellable: Gio.Cancellable | null,
): Promise<CommandResult> {
  const process = Gio.Subprocess.new(
    argv,
    Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE,
  );
  let timer: number | null = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, timeoutSeconds, () => {
    timer = null;
    process.force_exit();
    return GLib.SOURCE_REMOVE;
  });

  try {
    const [stdout] = await process.communicate_utf8_async(null, cancellable);
    return {succeeded: process.get_successful(), stdout: stdout ?? ''};
  } finally {
    if (timer !== null) GLib.source_remove(timer);
    if (cancellable?.is_cancelled()) process.force_exit();
  }
}
