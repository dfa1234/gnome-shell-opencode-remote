import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

import {readText} from '../shared/files.js';
import {send} from '../shared/http.js';
import type {OpenCodeState} from './state.js';

interface ServiceConfig {
  readonly remote?: {readonly route?: string};
}

interface Tunnel {
  readonly hostname?: string;
}

interface RunningServer {
  readonly url?: string;
}

/** Finds out whether the OpenCode server is reachable, through its tunnel first, then locally. */
export async function probeOpenCode(
  session: Soup.Session,
  cancellable: Gio.Cancellable | null,
): Promise<OpenCodeState> {
  // Written by OpenCode: the remote route, the tunnel host name, the running server.
  const [config, tunnel, server] = await Promise.all([
    readJson<ServiceConfig>([GLib.get_user_config_dir(), 'opencode', 'service.json'], cancellable),
    readJson<Tunnel>(
      [GLib.get_user_data_dir(), 'opentunnel', 'default', 'tunnel.json'],
      cancellable,
    ),
    readJson<RunningServer>([GLib.get_user_state_dir(), 'opencode', 'service.json'], cancellable),
  ]);

  const route = config?.remote?.route;
  const publicUrl =
    route && tunnel?.hostname ? `https://${route}.${tunnel.hostname}/api/health` : undefined;

  // The second attempt absorbs a short network hiccup.
  if (
    (await answers(session, publicUrl, cancellable)) ||
    (await answers(session, publicUrl, cancellable))
  )
    return 'reachable';
  if (!(await answers(session, server?.url, cancellable))) return 'stopped';
  return publicUrl ? 'no-tunnel' : 'not-configured';
}

async function readJson<T>(path: string[], cancellable: Gio.Cancellable | null): Promise<T | null> {
  try {
    const file = Gio.File.new_for_path(GLib.build_filenamev(path));
    return JSON.parse(await readText(file, cancellable)) as T;
  } catch (error) {
    if (cancellable?.is_cancelled()) throw error;
    return null;
  }
}

/**
 * Any HTTP answer below 500 counts, a 401 included: no password is ever sent. The tunnel's TLS key
 * only exists on this computer, so a valid HTTPS answer can only come from this OpenCode server.
 */
async function answers(
  session: Soup.Session,
  url: string | undefined,
  cancellable: Gio.Cancellable | null,
): Promise<boolean> {
  const message = url ? Soup.Message.new('GET', url) : null;
  if (!message) return false;

  // A kept-alive connection could hide that new ones no longer get through.
  message.request_headers.append('Connection', 'close');
  message.add_flags(Soup.MessageFlags.NO_REDIRECT | Soup.MessageFlags.NEW_CONNECTION);
  try {
    await send(session, message, cancellable);
    return message.status_code > 0 && message.status_code < 500;
  } catch (error) {
    if (cancellable?.is_cancelled()) throw error;
    return false;
  }
}
