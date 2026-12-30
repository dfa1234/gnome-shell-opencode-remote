// Reads the GitHub Copilot AI credits used in the current billing cycle.
// No GNOME Shell import here, so that check.js can run it.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

export const SCHEMA = 'org.gnome.shell.extensions.opencode-remote';

// The endpoint Copilot clients read their quota from. It is not documented, so
// a GitHub update can change it.
const USAGE_URL = 'https://api.github.com/copilot_internal/user';

// The token stays in gh's own store: it is asked for at each reading and never kept.
// The account only has to be signed in to gh, not to be its active account.
function ghToken(account, cancel) {
    return new Promise((resolve, reject) => {
        const gh = Gio.Subprocess.new(
            ['gh', 'auth', 'token', '--hostname', 'github.com', ...account ? ['--user', account] : []],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        gh.communicate_utf8_async(null, cancel, (process, result) => {
            try {
                const [, output] = process.communicate_utf8_finish(result);
                resolve(process.get_successful() ? output.trim() : '');
            } catch (error) {
                reject(error);
            }
        });
    });
}

function get(session, token, cancel) {
    const message = Soup.Message.new('GET', USAGE_URL);
    message.request_headers.append('Authorization', `Bearer ${token}`);
    message.request_headers.append('Accept', 'application/json');
    message.request_headers.append('User-Agent', 'gnome-shell-opencode-remote');
    return new Promise((resolve, reject) => {
        session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancel, (source, result) => {
            try {
                const bytes = source.send_and_read_finish(result);
                resolve({status: message.status_code, text: new TextDecoder().decode(bytes.get_data())});
            } catch (error) {
                reject(error);
            }
        });
    });
}

// The snapshot kept its name from the premium requests era: it counts AI credits now.
export function parseCredits(text) {
    const user = JSON.parse(text);
    const credits = user.quota_snapshots?.premium_interactions?.credits_used;
    if (!Number.isFinite(credits))
        throw new Error('no credit count in the answer');
    return {credits, reset: user.quota_reset_date ?? null};
}

const format = count => Math.round(count).toLocaleString('en-US');

export function creditsLabel({credits, reset, error} = {}, threshold = 0) {
    if (error)
        return `Copilot: ${error}`;
    if (credits === undefined)
        return 'Copilot: Checking…';
    const used = `${format(credits)}${threshold > 0 ? ` / ${format(threshold)}` : ''} AI credits`;
    return reset ? `Copilot: ${used}, resets ${reset}` : `Copilot: ${used}`;
}

// The alert to show, or null. The key identifies the cycle and the threshold,
// so that each pair alerts once.
export function thresholdAlert({credits, reset, error} = {}, threshold, alerted) {
    if (error || credits === undefined || threshold <= 0 || credits < threshold)
        return null;
    const key = `${reset}:${threshold}`;
    if (key === alerted)
        return null;
    return {key, message: `${format(credits)} AI credits used. Your threshold is ${format(threshold)} AI credits.`};
}

export async function copilotCredits(session, cancel = null, account = '') {
    const who = account || 'to GitHub';
    try {
        const token = await ghToken(account, cancel);
        if (!token)
            return {error: `sign in ${who} with gh auth login`};
        const {status, text} = await get(session, token, cancel);
        if (status === 401)
            return {error: `sign in ${who} again with gh auth login`};
        if (status !== 200)
            return {error: `GitHub answered ${status}`};
        return parseCredits(text);
    } catch (error) {
        if (cancel?.is_cancelled())
            throw error;
        return {error: 'credits unavailable'};
    }
}
