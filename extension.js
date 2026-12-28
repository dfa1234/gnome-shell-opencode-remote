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

const CHECK_INTERVAL_SECONDS = 60;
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
    _init({onCheck, onStart}) {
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
        this.menu.addAction('Check now', onCheck);
        this._start = this.menu.addAction('Start OpenCode', onStart);

        this.setState();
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
        this._indicator = new Indicator({
            onCheck: () => this._check(),
            onStart: () => this._startServer(),
        });
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, 'right');

        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, CHECK_INTERVAL_SECONDS, () => {
            this._check();
            return GLib.SOURCE_CONTINUE;
        });
        this._check();
    }

    disable() {
        GLib.source_remove(this._timeoutId);
        this._timeoutId = null;
        if (this._startTimeoutId)
            GLib.source_remove(this._startTimeoutId);
        this._startTimeoutId = null;
        this._cancellable.cancel();
        this._cancellable = null;
        this._session = null;
        this._running = null;
        this._indicator.destroy();
        this._indicator = null;
    }

    async _check() {
        const cancellable = this._cancellable;
        if (this._running === cancellable)
            return;

        this._running = cancellable;
        try {
            const state = await checkAll(this._session, cancellable);
            if (!cancellable.is_cancelled())
                this._indicator.setState(state);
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
