import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {State, createSession, checkAll, lights} from './probe.js';
import {claudeUsage, readCodexUsage, claudeAvailable, becameAvailable} from './usage.js';
import {SCHEMA, copilotCredits, creditsLabel, thresholdAlert} from './copilot.js';

const CHECK_INTERVAL_SECONDS = 60;
const USAGE_INTERVAL_SECONDS = 300;
// The credit count moves slowly: no need to ask GitHub every minute.
const CREDITS_INTERVAL_SECONDS = 15 * 60;
// The tunnel takes a few seconds to open once the server has started.
const CHECK_AFTER_START_SECONDS = 15;
const START_COMMAND = ['systemctl', '--user', 'start', 'opencode-remote.service'];

const LABELS = {
    [State.CHECKING]: 'Checking…',
    [State.REACHABLE]: 'Reachable from your phone',
    [State.NO_TUNNEL]: 'Running, but not reachable from outside',
    [State.NOT_CONFIGURED]: 'Running, but remote access is not set up',
    [State.ERROR]: 'Check failed',
    [State.STOPPED]: 'Stopped',
};

function menuDot(item) {
    const dot = new St.Widget({y_align: Clutter.ActorAlign.CENTER});
    item.insert_child_at_index(dot, 0);
    return dot;
}

function setDot(dot, active) {
    dot.style_class = `opencode-remote-dot opencode-remote-${active ? 'green' : 'red'}`;
}

const Indicator = GObject.registerClass(
class OpenCodeRemoteIndicator extends PanelMenu.Button {
    _init({onCheck, onStart, onSettings}) {
        super._init(0.5, 'Remote access');

        this._dot = new St.Widget({y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._dot);

        this._status = new PopupMenu.PopupMenuItem('', {reactive: false});
        this._codex = new PopupMenu.PopupMenuItem('', {reactive: false});
        this._claude = new PopupMenu.PopupMenuItem('', {reactive: false});
        this._openCodeDot = menuDot(this._status);
        this._codexDot = menuDot(this._codex);
        this._claudeDot = menuDot(this._claude);
        this._lastCheck = new PopupMenu.PopupMenuItem('Not checked yet', {reactive: false});
        this.menu.addMenuItem(this._status);
        this.menu.addMenuItem(this._codex);
        this.menu.addMenuItem(this._claude);
        this.menu.addMenuItem(this._lastCheck);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._claudeUsage = new PopupMenu.PopupMenuItem('Claude usage: Checking…', {reactive: false});
        this._codexUsage = new PopupMenu.PopupMenuItem('Codex usage: Checking…', {reactive: false});
        this.menu.addMenuItem(this._claudeUsage);
        this.menu.addMenuItem(this._codexUsage);
        this._credits = new PopupMenu.PopupMenuItem(creditsLabel(), {reactive: false});
        this.menu.addMenuItem(this._credits);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.menu.addAction('Check now', onCheck);
        this._start = this.menu.addAction('Start OpenCode', onStart);
        this.menu.addAction('Settings', onSettings);

        this.setState();
    }

    setUsage(provider, text) {
        this[`_${provider}Usage`].label.text = text;
    }

    setCredits(credits, threshold) {
        this._credits.label.text = creditsLabel(credits, threshold);
    }

    setState(result = {}) {
        const {openCode = State.CHECKING, codex = 'checking…', claude} = result;
        const active = lights(result);
        setDot(this._dot, active.openCode);
        setDot(this._openCodeDot, active.openCode);
        setDot(this._codexDot, active.codex);
        setDot(this._claudeDot, active.claude);
        this._status.label.text = `OpenCode: ${LABELS[openCode]}`;
        this._codex.label.text = `Codex Remote: ${codex}`;
        const bridge = claude === undefined ? 'Checking…' : claude ? 'Session active' : 'No session detected';
        this._claude.label.text = `Claude Remote: ${bridge}`;
        this._start.visible = openCode === State.STOPPED;
        this.accessible_name = [this._status, this._codex, this._claude].map(item => item.label.text).join(', ');
        if (openCode !== State.CHECKING)
            this._lastCheck.label.text = `Last check at ${GLib.DateTime.new_now_local().format('%H:%M:%S')}`;
    }
});

export default class OpenCodeRemoteExtension extends Extension {
    enable() {
        this._cancellable = new Gio.Cancellable();
        this._session = createSession();
        this._settings = this.getSettings(SCHEMA);
        this._indicator = new Indicator({
            onCheck: () => { this._check(true); this._checkUsage(); },
            onStart: () => this._startServer(),
            onSettings: () => this.openPreferences(),
        });
        this._settingsId = this._settings.connect('changed', (_, key) => {
            if (key === 'copilot-account')
                this._creditsAt = null;
            if (key !== 'copilot-alerted')
                this._showCredits();
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');

        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CHECK_INTERVAL_SECONDS, () => {
            this._check();
            return GLib.SOURCE_CONTINUE;
        });
        this._usageTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, USAGE_INTERVAL_SECONDS, () => {
            this._checkUsage();
            return GLib.SOURCE_CONTINUE;
        });
        this._check();
        this._checkUsage();
    }

    disable() {
        GLib.source_remove(this._timeoutId);
        this._timeoutId = null;
        GLib.source_remove(this._usageTimeoutId);
        this._usageTimeoutId = null;
        if (this._startTimeoutId)
            GLib.source_remove(this._startTimeoutId);
        this._startTimeoutId = null;
        this._cancellable.cancel();
        this._cancellable = null;
        this._session = null;
        this._running = null;
        this._usageRunning = null;
        this._availability = null;
        this._creditsAt = null;
        this._lastCredits = null;
        this._settings.disconnect(this._settingsId);
        this._settings = null;
        this._indicator.destroy();
        this._indicator = null;
    }

    async _checkUsage() {
        const cancellable = this._cancellable;
        if (this._usageRunning === cancellable)
            return;
        this._usageRunning = cancellable;
        const checks = [
            ['claude', claudeUsage, usage => ({
                text: `Claude (5h): ${usage.used}% used, resets ${usage.reset} · weekly: ${usage.weeklyUsed}%`,
                available: claudeAvailable(usage),
            })],
            ['codex', readCodexUsage, usage => {
                const reset = usage.reset
                    ? GLib.DateTime.new_from_unix_local(usage.reset)?.format('%b %d, %H:%M')
                    : null;
                return {
                    text: `Codex: ${usage.used}% used${reset ? `, resets ${reset}` : ''}`,
                    available: typeof usage.allowed === 'boolean' ? usage.allowed : null,
                };
            }],
        ];
        try {
            await Promise.all(checks.map(async ([name, read, format]) => {
                try {
                    const usage = format(await read(cancellable));
                    if (cancellable.is_cancelled())
                        return;
                    this._availability ??= {};
                    if (becameAvailable(this._availability[name], usage.available))
                        Main.notify('OpenCode Remote', name === 'claude'
                            ? 'Claude session and all-model weekly limits are no longer full. Model-specific limits may still apply.'
                            : 'Codex reports that included usage is available again.');
                    if (usage.available !== null)
                        this._availability[name] = usage.available;
                    this._indicator.setUsage(name, usage.text);
                } catch (error) {
                    if (!cancellable.is_cancelled()) {
                        this._indicator.setUsage(name, `${name === 'claude' ? 'Claude' : 'Codex'} usage: Unavailable`);
                        console.error(`${this.uuid}: ${name} usage check failed`, error);
                    }
                }
            }));
        } finally {
            if (this._usageRunning === cancellable)
                this._usageRunning = null;
        }
    }

    async _check(refreshCredits = false) {
        const cancellable = this._cancellable;
        if (this._running === cancellable)
            return;

        this._running = cancellable;
        try {
            const now = GLib.get_monotonic_time() / 1e6;
            const creditsDue = refreshCredits || !this._creditsAt || now - this._creditsAt >= CREDITS_INTERVAL_SECONDS;
            const [state, credits] = await Promise.all([
                checkAll(this._session, cancellable),
                creditsDue ? copilotCredits(this._session, cancellable, this._settings.get_string('copilot-account')) : null,
            ]);
            if (cancellable.is_cancelled())
                return;
            this._indicator.setState(state);
            if (credits) {
                this._creditsAt = now;
                this._lastCredits = credits;
                this._showCredits();
            }
        } catch (error) {
            if (!cancellable.is_cancelled()) {
                this._indicator.setState({openCode: State.ERROR, codex: "unknown", claude: false});
                console.error(`${this.uuid}: check failed`, error);
            }
        } finally {
            if (this._running === cancellable)
                this._running = null;
        }
    }

    // Called after each reading and when a setting changes.
    _showCredits() {
        const threshold = this._settings.get_int('copilot-threshold');
        this._indicator.setCredits(this._lastCredits ?? undefined, threshold);
        const alert = thresholdAlert(this._lastCredits ?? undefined, threshold, this._settings.get_string('copilot-alerted'));
        if (alert) {
            Main.notify('Copilot monthly threshold reached', alert.message);
            this._settings.set_string('copilot-alerted', alert.key);
        }
        if (this._creditsAt === null)
            this._check();
    }

    _startServer() {
        try {
            Gio.Subprocess.new(START_COMMAND, Gio.SubprocessFlags.NONE);
        } catch (error) {
            Main.notifyError('OpenCode Remote', error.message);
            return;
        }

        this._indicator.setState();
        if (this._startTimeoutId)
            GLib.source_remove(this._startTimeoutId);
        this._startTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CHECK_AFTER_START_SECONDS, () => {
            this._startTimeoutId = null;
            this._check();
            return GLib.SOURCE_REMOVE;
        });
    }
}
