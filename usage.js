import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {codexUsage} from './remote.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

export function parseClaudeUsage(output) {
    if (/showing last.known usage|usage request failed|rate limited until/i.test(output))
        throw new Error('Claude returned stale or unavailable usage');
    const session = output.match(/^Current session:\s*(\d+(?:\.\d+)?)% used[^\n]*?resets\s+([^\n]+)/im);
    const week = output.match(/^Current week \(all models\):\s*(\d+(?:\.\d+)?)% used/im);
    if (!session || !week)
        throw new Error('Claude usage output is missing limits');
    const used = Number(session[1]);
    const weeklyUsed = Number(week[1]);
    if (used > 100 || weeklyUsed > 100)
        throw new Error('Claude returned invalid usage percentages');
    return {used, weeklyUsed, reset: session[2].trim()};
}

export async function claudeUsage(cancellable = null) {
    const executable = GLib.build_filenamev([GLib.get_home_dir(), '.local', 'bin', 'claude']);
    const process = Gio.Subprocess.new(
        [executable, '--safe-mode', '--no-chrome', '--no-session-persistence', '-p', '/usage', '--tools', ''],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 30, () => {
        process.force_exit();
        return GLib.SOURCE_REMOVE;
    });
    try {
        const [stdout] = await process.communicate_utf8_async(null, cancellable);
        if (!process.get_successful())
            throw new Error(process.get_if_exited()
                ? `Claude usage command exited with status ${process.get_exit_status()}`
                : 'Claude usage command was terminated');
        return parseClaudeUsage(stdout);
    } finally {
        if (GLib.MainContext.default().find_source_by_id(timeout))
            GLib.source_remove(timeout);
        if (cancellable?.is_cancelled())
            process.force_exit();
    }
}

export function parseCodexUsage(result) {
    const primary = result?.rateLimits?.primary;
    if (!primary || !Number.isFinite(primary.usedPercent) ||
        primary.usedPercent < 0 || primary.usedPercent > 100)
        throw new Error('Codex usage is unavailable');
    return {
        used: primary.usedPercent,
        reset: Number.isSafeInteger(primary.resetsAt) ? primary.resetsAt : null,
        allowed: result.ordinaryUsageAllowed,
    };
}

export async function readCodexUsage(cancellable = null) {
    return parseCodexUsage(await codexUsage(cancellable));
}

export function becameAvailable(previous, current) {
    return previous === false && current === true;
}

export function claudeAvailable(usage) {
    return usage.used < 100 && usage.weeklyUsed < 100;
}
