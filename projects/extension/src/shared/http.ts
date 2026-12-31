import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Soup from 'gi://Soup?version=3.0';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');

const TIMEOUT_SECONDS = 10;

export const createHttpSession = () => new Soup.Session({timeout: TIMEOUT_SECONDS});

/** Sends the message and returns the body. The status is on the message. */
export async function send(
  session: Soup.Session,
  message: Soup.Message,
  cancellable: Gio.Cancellable | null,
): Promise<string> {
  const bytes = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
  return new TextDecoder().decode(bytes.get_data() ?? undefined);
}
