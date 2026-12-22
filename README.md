# OpenCode Remote

A GNOME Shell extension that shows in the top bar whether this computer's OpenCode server can be reached from a phone,
and a systemd user service that starts that server at sign-in.

| Dot | Meaning |
| --- | --- |
| Green | The public address answers: the phone should be able to connect |
| Orange | OpenCode is running, but its public address does not answer, or remote access is not set up |
| Red | OpenCode is not running |
| Grey | Check in progress |

It checks once a minute. Its menu gives the detail, **Check now**, and **Start OpenCode** when the server is stopped.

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

On Wayland, GNOME Shell only discovers a new extension, and only reloads changed code, at sign-in: sign out and back in.

## How it works

| File | Role |
| --- | --- |
| `probe.js` | Finds the state: public address first, then the local server |
| `extension.js` | The dot, its menu and the timer |
| `check.js` | Runs one check from a terminal: `gjs -m check.js` |
| `systemd/opencode-remote.service` | Runs `opencode service start`, which reuses a server that is already running |

The check requests the server's public address from this computer, without sending the password: a 401 answer is enough.
The addresses come from files OpenCode writes (`service.json` and OpenTunnel's `tunnel.json`). They are not a documented
interface, so an OpenCode update can move them.

## Limits

- Green means reachable now. A suspended computer, closed lid included, is not reachable.
- The check leaves from this computer: it cannot see a problem on the phone's own network.
- The service runs at sign-in, not at boot, and does not restart a server that stops later.

## License

[MIT](LICENSE)
