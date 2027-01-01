# OpenCode Remote

> **Note:** this project was vibe coded.

The panel light is green when OpenCode is reachable and red otherwise. Each menu row has its own light.

- OpenCode answers through its public tunnel.
- Codex reports connected through `remoteControl/status/read` on the local daemon socket.
- Claude has a session with a bridge ID and a matching live Linux process. This checks local session presence only.

The menu shows each result and refreshes every minute or on **Check now**. For two minutes after sign-in or unlock,
what is not ready yet is checked again every 10 seconds, usage included.
The local socket protocol and Claude session file format can change across releases.

The menu also shows the GitHub Copilot AI credits used in the current billing cycle, read every 15 minutes or on
**Check now**. **Settings** opens the preferences: the GitHub account to read, and a monthly threshold that shows a
notification once per billing cycle. The account must be signed in to the GitHub CLI (`gh auth login`), without having
to be its active account: the token is asked from `gh` at each reading and never stored.

The menu also shows Claude Code's five-hour usage and the Codex account's primary
usage window. Usage refreshes every five minutes and on **Check now**. After a
limit is reached, a notification appears when a subsequent check reports that
usage is available again. A limit that resets while the screen is locked or the
desktop is signed out is notified after the next unlock or sign-in. Claude's all-model weekly limit is also checked;
model-specific limits may still apply. Codex notifications require the service
to report `ordinaryUsageAllowed`. These are Codex limits, not chatgpt.com
conversation limits.

Claude usage runs `~/.local/bin/claude -p /usage` in safe mode; it requires an
authenticated Claude Code subscription. Claude's command or the Codex service
can rate-limit or fail usage checks, in which case the menu shows **Unavailable**
instead of stale figures. Usage data and notifications depend on the extension
running; it does not send notifications while the desktop is signed out.

Written for GNOME Shell 50 on Ubuntu, and tested with OpenCode 2.4.5.

This is an independent project. It is not affiliated with, or endorsed by, OpenCode, OpenAI, Anthropic or GitHub.

## Install

Remote access must already be enabled in OpenCode. It exposes the server to the internet, protected by its password.

Building needs Node (see `.nvmrc`), npm and `glib-compile-schemas`. The Copilot row also needs the GitHub CLI.

Build the extension, link the result, and register it:

```bash
npm ci
npm run build
ln -sfn "$PWD/dist/extension" ~/.local/share/gnome-shell/extensions/opencode-remote@dfa1234
extensions=$(gsettings get org.gnome.shell enabled-extensions)
case "$extensions" in
  *opencode-remote@dfa1234*) ;;
  *) gsettings set org.gnome.shell enabled-extensions "${extensions%]}, 'opencode-remote@dfa1234']" ;;
esac
```

Enable the start at sign-in. The unit runs `opencode` through a `zsh` login shell: change its `ExecStart` if you use
another shell.

```bash
systemctl --user enable "$PWD/projects/systemd/opencode-remote.service"
```

Optional Codex Remote Control startup requires an authenticated CLI at `~/.local/bin/codex`.
This starts the daemon independently of OpenCode.

```bash
systemctl --user enable --now "$PWD/projects/systemd/codex-remote.service"
```

To open a Claude Code background session at sign-in, install the CLI in `~/.local/bin`, install `jq`, and trust `~/repositories` in Claude. The unit expects this checkout at `~/repositories/gnome-shell-opencode-remote`.

```bash
systemctl --user enable --now "$PWD/projects/systemd/claude-remote.service"
```

On Wayland, GNOME Shell only discovers a new extension, and only reloads changed code, at sign-in: sign out and back in.

## Development

The code is TypeScript, compiled file by file to the JavaScript that GNOME Shell loads: no bundle, no runtime
dependency. Node is only needed to build. The tests also need `gjs`.

| Command                                               | Role                                                                            |
| ----------------------------------------------------- | ------------------------------------------------------------------------------- |
| `npm run build`                                       | Compiles the extension into `dist/extension`                                    |
| `npm test`                                            | Builds, then runs the Vitest tests. `npm run coverage` adds the coverage report |
| `npm run typecheck`, `npm run lint`, `npm run format` | TypeScript, ESLint, Prettier                                                    |
| `npm run check`                                       | Builds, then runs one check from the terminal and prints the result             |
| `npm run pack`                                        | Writes the archive for extensions.gnome.org into `dist/`                        |

## How it works

Everything is in `projects/extension/src`:

| Path                      | Role                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| `extension.ts`            | Creates the indicator and the monitor, and destroys them                                    |
| `monitor.ts`              | Runs the periodic checks, shows the results and the notifications                           |
| `prefs.ts`, `settings.ts` | The preferences window and the setting names, with `../schemas/` for the stored settings    |
| `menu/`                   | The panel light and its menu. `texts.ts` holds every text of the menu and the notifications |
| `opencode/`               | Finds the server: public address first, then the local server                               |
| `claude/`                 | Finds live remote sessions, reads the usage limits                                          |
| `codex/`                  | Talks to the local daemon: remote status and usage limits                                   |
| `copilot/`                | Reads the AI credits from GitHub's quota endpoint, which is not documented                  |
| `remote/`                 | Gathers the three remote statuses and decides the lights                                    |
| `shared/`                 | Polling, commands, files, HTTP                                                              |
| `check.ts`                | One check from a terminal: `gjs -m dist/extension/check.js [github-account]`                |

Parsing, texts and rules stay in modules without any `gi://` import, so that Vitest runs them in Node.
`projects/extension/test` runs the built modules in GJS, against an empty home directory.

`projects/systemd/opencode-remote.service` runs `opencode service start`, which reuses a server that is already running.

The check requests the server's public address from this computer, without sending the password: a 401 answer is enough.
The addresses come from files OpenCode writes (`service.json` and OpenTunnel's `tunnel.json`). They are not a documented
interface, so an OpenCode update can move them.

## Limits

- The lights reflect the last completed checks. A suspended computer, closed lid included, is not reachable.
- The check leaves from this computer: it cannot see a problem on the phone's own network.
- The service runs at sign-in, not at boot, and does not restart a server that stops later.

## License

[MIT](LICENSE)
