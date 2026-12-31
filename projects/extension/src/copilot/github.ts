import type Gio from 'gi://Gio';
import Soup from 'gi://Soup?version=3.0';

import {runCommand} from '../shared/command.js';
import {send} from '../shared/http.js';
import {parseCredits, type CreditsReading} from './credits.js';

/**
 * The endpoint Copilot clients read their quota from. It is not documented, so a GitHub update can
 * change it.
 */
const USAGE_URL = 'https://api.github.com/copilot_internal/user';
const TOKEN_TIMEOUT_SECONDS = 30;

/** Reads the AI credits used in the current billing cycle. An empty account is gh's active one. */
export async function readCredits(
  session: Soup.Session,
  account: string,
  cancellable: Gio.Cancellable | null,
): Promise<CreditsReading> {
  const who = account || 'to GitHub';
  try {
    const token = await readToken(account, cancellable);
    if (!token) return {error: `sign in ${who} with gh auth login`};

    const message = Soup.Message.new('GET', USAGE_URL);
    message.request_headers.append('Authorization', `Bearer ${token}`);
    message.request_headers.append('Accept', 'application/json');
    message.request_headers.append('User-Agent', 'gnome-shell-opencode-remote');
    const body = await send(session, message, cancellable);

    if (message.status_code === 401) return {error: `sign in ${who} again with gh auth login`};
    if (message.status_code !== 200) return {error: `GitHub answered ${message.status_code}`};
    return parseCredits(body);
  } catch (error) {
    if (cancellable?.is_cancelled()) throw error;
    return {error: 'credits unavailable'};
  }
}

/**
 * The token stays in gh's own store: it is asked for at each reading and never kept. The account
 * only has to be signed in to gh, not to be its active account.
 */
async function readToken(account: string, cancellable: Gio.Cancellable | null): Promise<string> {
  const user = account ? ['--user', account] : [];
  const {succeeded, stdout} = await runCommand(
    ['gh', 'auth', 'token', '--hostname', 'github.com', ...user],
    TOKEN_TIMEOUT_SECONDS,
    cancellable,
  );
  return succeeded ? stdout.trim() : '';
}
