// Finds out whether the OpenCode server is reachable, locally and through its
// remote-access tunnel. No GNOME Shell import here, so that check.js can run it.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {codexStatus, claudeActive} from './remote.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

export const State = {
    CHECKING: 'checking',
    ERROR: 'error',
    REACHABLE: 'reachable',
    NO_TUNNEL: 'no-tunnel',
    NOT_CONFIGURED: 'not-configured',
    STOPPED: 'stopped',
};

const TIMEOUT_SECONDS = 10;

const defaultFiles = () => ({
    // Written by OpenCode: the remote route, the tunnel host name, the running server.
    config: GLib.build_filenamev([GLib.get_user_config_dir(), 'opencode', 'service.json']),
    tunnel: GLib.build_filenamev([GLib.get_user_data_dir(), 'opentunnel', 'default', 'tunnel.json']),
    server: GLib.build_filenamev([GLib.get_user_state_dir(), 'opencode', 'service.json']),
});

async function readJson(path, cancellable) {
    try {
        const [contents] = await Gio.File.new_for_path(path).load_contents_async(cancellable);
        return JSON.parse(new TextDecoder().decode(contents));
    } catch (error) {
        if (error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
            throw error;
        return null;
    }
}

// Any HTTP answer below 500 counts, a 401 included: no password is ever sent.
// The tunnel's TLS key only exists on this computer, so a valid HTTPS answer
// can only come from this OpenCode server.
async function answers(session, url, cancellable) {
    const message = url ? Soup.Message.new('GET', url) : null;
    if (!message)
        return false;

    // A kept-alive connection could hide that new ones no longer get through.
    message.request_headers.append('Connection', 'close');
    message.add_flags(Soup.MessageFlags.NO_REDIRECT | Soup.MessageFlags.NEW_CONNECTION);
    try {
        await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
        return message.status_code > 0 && message.status_code < 500;
    } catch (error) {
        if (cancellable?.is_cancelled())
            throw error;
        return false;
    }
}

export const createSession = () => new Soup.Session({timeout: TIMEOUT_SECONDS});

export async function probe(session, cancellable = null, files = defaultFiles()) {
    const [config, tunnel, server] = await Promise.all(
        [files.config, files.tunnel, files.server].map(path => readJson(path, cancellable)));

    const route = config?.remote?.route;
    const publicUrl = route && tunnel?.hostname ? `https://${route}.${tunnel.hostname}/api/health` : null;

    // The second attempt absorbs a short network hiccup.
    if (await answers(session, publicUrl, cancellable) || await answers(session, publicUrl, cancellable))
        return State.REACHABLE;
    if (!await answers(session, server?.url, cancellable))
        return State.STOPPED;
    return publicUrl ? State.NO_TUNNEL : State.NOT_CONFIGURED;
}

export function lights({openCode, codex, claude}) {
    return {
        openCode: openCode === State.REACHABLE,
        codex: codex === 'connected',
        claude: claude === true,
    };
}

export async function checkAll(session, cancel = null) {
    const [openCode, codex, claude] = await Promise.all([
        probe(session, cancel), codexStatus(cancel).catch(() => 'unavailable'),
        claudeActive(cancel).catch(() => false),
    ]);
    return {openCode, codex, claude};
}
