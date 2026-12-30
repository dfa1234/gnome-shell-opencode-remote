# OpenCode Remote

The panel light is green when OpenCode is reachable and red otherwise. Each menu row has its own light.

- OpenCode answers through its public tunnel.
- Codex reports connected through `remoteControl/status/read` on the local daemon socket.
- Claude has a session with a bridge ID and a matching live Linux process. This checks local session presence only.

The menu shows each result and refreshes every minute or on **Check now**.
The local socket protocol and Claude session file format can change across releases.

The menu also shows the GitHub Copilot AI credits used in the current billing cycle, read every 15 minutes or on
**Check now**. **Settings** opens the preferences: the GitHub account to read, and a monthly threshold that shows a
notification once per billing cycle. The account must be signed in to the GitHub CLI (`gh auth login`), without having
to be its active account: the token is asked from `gh` at each reading and never stored.

The menu also shows Claude Code's five-hour usage and the Codex account's primary
usage window. Usage refreshes every five minutes and on **Check now**. After a
limit is reached, a notification appears when a subsequent check reports that
usage is available again. Claude's all-model weekly limit is also checked;
model-specific limits may still apply. Codex notifications require the service
to report `ordinaryUsageAllowed`. These are Codex limits, not chatgpt.com
conversation limits.

Claude usage runs `~/.local/bin/claude -p /usage` in safe mode; it requires an
authenticated Claude Code subscription. Claude's command or the Codex service
can rate-limit or fail usage checks, in which case the menu shows **Unavailable**
instead of stale figures. Usage data and notifications depend on the extension
running; it does not send notifications while the desktop is signed out.

Written for GNOME Shell 50 on Ubuntu, and tested with OpenCode 2.4.5.

## Install

Remote access must already be enabled in OpenCode. It exposes the server to the internet, protected by its password.

Compile the settings schema, link this checkout as an extension, and register it:

```bash
glib-compile-schemas schemas
ln -s "$PWD" ~/.local/share/gnome-shell/extensions/opencode-remote@dfa1234
extensions=$(gsettings get org.gnome.shell enabled-extensions)
case "$extensions" in
  *opencode-remote@dfa1234*) ;;
  *) gsettings set org.gnome.shell enabled-extensions "${extensions%]}, 'opencode-remote@dfa1234']" ;;
esac
```

Enable the start at sign-in:

```bash
systemctl --user enable "$PWD/systemd/opencode-remote.service"
```

Optional Codex Remote Control startup requires an authenticated CLI at `~/.local/bin/codex`.
This starts the daemon independently of OpenCode.

```bash
systemctl --user enable --now "$PWD/systemd/codex-remote.service"
```

To open a Claude Code background session at sign-in, install the CLI in `~/.local/bin`, install `jq`, and trust `~/repositories` in Claude. The unit expects this checkout at `~/repositories/gnome-shell-opencode-remote`.

```bash
systemctl --user enable --now "$PWD/systemd/claude-remote.service"
```

On Wayland, GNOME Shell only discovers a new extension, and only reloads changed code, at sign-in: sign out and back in.

## How it works

| File | Role |
| --- | --- |
| `remote.js` | Checks the Codex socket and live Claude sessions |
| `test.js` | Tests status combinations and missing services with `gjs -m test.js` |
| `usage.js` | Reads Claude and Codex usage and detects limit recovery |
| `copilot.js` | Reads the Copilot AI credits from GitHub's quota endpoint, which is not documented |
| `prefs.js` | The preferences window, with `schemas/` for the stored settings |
| `probe.js` | Finds the state: public address first, then the local server |
| `extension.js` | The dot, its menu and the timer |
| `check.js` | Runs one check from a terminal: `gjs -m check.js [github-account]` |
| `systemd/opencode-remote.service` | Runs `opencode service start`, which reuses a server that is already running |

The check requests the server's public address from this computer, without sending the password: a 401 answer is enough.
The addresses come from files OpenCode writes (`service.json` and OpenTunnel's `tunnel.json`). They are not a documented
interface, so an OpenCode update can move them.

## Limits

- The lights reflect the last completed checks. A suspended computer, closed lid included, is not reachable.
- The check leaves from this computer: it cannot see a problem on the phone's own network.
- The service runs at sign-in, not at boot, and does not restart a server that stops later.

## License

[MIT](LICENSE)
