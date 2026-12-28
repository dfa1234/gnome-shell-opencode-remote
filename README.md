# OpenCode Remote

The panel light is green when OpenCode is reachable and red otherwise. Each menu row has its own light.

- OpenCode answers through its public tunnel.
- Codex reports connected through `remoteControl/status/read` on the local daemon socket.
- Claude has a session with a bridge ID and a matching live Linux process. This checks local session presence only.

The menu shows each result and refreshes every minute or on **Check now**.
The local socket protocol and Claude session file format can change across releases.


Written for GNOME Shell 50 on Ubuntu, and tested with OpenCode 2.4.5.

## Install

Remote access must already be enabled in OpenCode. It exposes the server to the internet, protected by its password.

Link this checkout as an extension, and register it:

```bash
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
| `probe.js` | Finds the state: public address first, then the local server |
| `extension.js` | The dot, its menu and the timer |
| `check.js` | Runs one check from a terminal: `gjs -m check.js` |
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
