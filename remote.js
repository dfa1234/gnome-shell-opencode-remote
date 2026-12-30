import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'websocket_connect_async', 'websocket_connect_finish');

async function codexRequest(method, parent = null, home = GLib.get_home_dir()) {
    const socket = new Gio.UnixSocketAddress({
        path: GLib.build_filenamev([home, '.codex', 'app-server-control', 'app-server-control.sock']),
    });
    const session = new Soup.Session({remote_connectable: socket});
    const cancel = new Gio.Cancellable();
    const parentId = parent?.connect(() => cancel.cancel());
    const timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
        cancel.cancel();
        return GLib.SOURCE_CONTINUE;
    });
    let ws;
    try {
        const request = Soup.Message.new('GET', 'ws://localhost/');
        ws = await session.websocket_connect_async(request, null, null, GLib.PRIORITY_DEFAULT, cancel);
        return await new Promise(resolve => {
            cancel.connect(() => resolve(null));
            ws.connect('closed', () => resolve(null));
            ws.connect('message', (_, type, bytes) => {
                if (type !== Soup.WebsocketDataType.TEXT)
                    return;
                try {
                    const reply = JSON.parse(new TextDecoder().decode(bytes.get_data()));
                    if (reply.id === 1 && reply.result) {
                        ws.send_text(JSON.stringify({method: 'initialized'}));
                        ws.send_text(JSON.stringify({id: 2, method}));
                    } else if (reply.id === 2 || reply.error) {
                        resolve(reply.result ?? null);
                    }
                } catch {
                    resolve(null);
                }
            });
            ws.send_text(JSON.stringify({id: 1, method: 'initialize', params: {
                clientInfo: {name: 'remote_indicator', version: '1'},
                capabilities: {experimentalApi: true},
            }}));
        });
    } catch {
        return null;
    } finally {
        GLib.source_remove(timer);
        if (parentId)
            parent.disconnect(parentId);
        if (ws?.state === Soup.WebsocketState.OPEN)
            ws.close(1000, null);
        session.abort();
    }
}

export async function codexStatus(parent = null, home = GLib.get_home_dir()) {
    return (await codexRequest('remoteControl/status/read', parent, home))?.status ?? 'unavailable';
}

export async function codexUsage(parent = null, home = GLib.get_home_dir()) {
    return codexRequest('account/rateLimits/read', parent, home);
}

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.File.prototype, 'load_bytes_async');

async function readText(file, cancel) {
    const [bytes] = await file.load_bytes_async(cancel);
    return new TextDecoder().decode(bytes.get_data());
}

async function liveBridge(file, cancel) {
    try {
        const session = JSON.parse(await readText(file, cancel));
        if (!session.bridgeSessionId || file.get_basename() !== `${session.pid}.json`)
            return false;
        // Match the process start time too, since Linux can reuse a PID.
        const stat = await readText(Gio.File.new_for_path(`/proc/${session.pid}/stat`), cancel);
        return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] === String(session.procStart);
    } catch {
        return false;
    }
}

export async function claudeActive(cancel = null, home = GLib.get_home_dir()) {
    const directory = Gio.File.new_for_path(GLib.build_filenamev([home, '.claude', 'sessions']));
    let entries;
    try {
        entries = await directory.enumerate_children_async('standard::name',
            Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancel);
        while (true) {
            const batch = await entries.next_files_async(32, GLib.PRIORITY_DEFAULT, cancel);
            if (!batch.length)
                return false;
            const files = batch.filter(info => /^\d+\.json$/.test(info.get_name()));
            if ((await Promise.all(files.map(info => liveBridge(entries.get_child(info), cancel)))).some(Boolean))
                return true;
        }
    } catch {
        return false;
    } finally {
        entries?.close(null);
    }
}
