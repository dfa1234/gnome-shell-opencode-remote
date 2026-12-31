import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'websocket_connect_async', 'websocket_connect_finish');

const TIMEOUT_SECONDS = 5;
const INITIALIZE_ID = 1;
const REQUEST_ID = 2;

interface Reply {
  readonly id?: number;
  readonly result?: unknown;
  readonly error?: unknown;
}

/**
 * Sends one request to the local Codex daemon, over the WebSocket it serves on a Unix socket.
 * Returns null when the daemon is absent, too slow, or answers with an error.
 */
export async function requestCodex(
  method: string,
  parent: Gio.Cancellable | null,
): Promise<unknown> {
  const session = new Soup.Session({
    remote_connectable: new Gio.UnixSocketAddress({
      path: GLib.build_filenamev([
        GLib.get_home_dir(),
        '.codex',
        'app-server-control',
        'app-server-control.sock',
      ]),
    }),
  });

  // Cancelled by the timeout or by the caller.
  const cancellable = new Gio.Cancellable();
  const parentId = parent?.connect(() => cancellable.cancel());
  const timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, TIMEOUT_SECONDS, () => {
    cancellable.cancel();
    return GLib.SOURCE_CONTINUE;
  });

  let socket: Soup.WebsocketConnection | null = null;
  try {
    socket = await session.websocket_connect_async(
      Soup.Message.new('GET', 'ws://localhost/'),
      null,
      null,
      GLib.PRIORITY_DEFAULT,
      cancellable,
    );
    return await exchange(socket, method, cancellable);
  } catch {
    return null;
  } finally {
    GLib.source_remove(timer);
    if (parentId) parent?.disconnect(parentId);
    if (socket?.state === Soup.WebsocketState.OPEN) socket.close(1000, null);
    session.abort();
  }
}

/** The protocol wants a handshake first: initialize, its answer, initialized, then the request. */
function exchange(
  socket: Soup.WebsocketConnection,
  method: string,
  cancellable: Gio.Cancellable,
): Promise<unknown> {
  const sendJson = (message: object) => socket.send_text(JSON.stringify(message));

  return new Promise((resolve) => {
    cancellable.connect(() => resolve(null));
    socket.connect('closed', () => resolve(null));
    socket.connect('message', (_socket, type, bytes) => {
      if (type !== Soup.WebsocketDataType.TEXT) return;
      try {
        const reply = JSON.parse(new TextDecoder().decode(bytes.get_data() ?? undefined)) as Reply;
        if (reply.id === INITIALIZE_ID && reply.result) {
          sendJson({method: 'initialized'});
          sendJson({id: REQUEST_ID, method});
        } else if (reply.id === REQUEST_ID || reply.error) {
          resolve(reply.result ?? null);
        }
      } catch {
        resolve(null);
      }
    });

    sendJson({
      id: INITIALIZE_ID,
      method: 'initialize',
      params: {
        clientInfo: {name: 'remote_indicator', version: '1'},
        capabilities: {experimentalApi: true},
      },
    });
  });
}
