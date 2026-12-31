import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {CHECKING, lights, type RemoteStatus} from '../remote/status.js';
import {
  TEXTS,
  claudeRemoteText,
  codexRemoteText,
  creditsText,
  lastCheckText,
  openCodeText,
} from './texts.js';

interface IndicatorActions {
  readonly onCheck: () => void;
  readonly onStart: () => void;
  readonly onSettings: () => void;
}

const createDot = () => new St.Widget({y_align: Clutter.ActorAlign.CENTER});

function setDot(dot: St.Widget, active: boolean): void {
  dot.style_class = `opencode-remote-dot opencode-remote-${active ? 'green' : 'red'}`;
}

/** The light in the panel and its menu. */
export class Indicator extends PanelMenu.Button {
  static {
    GObject.registerClass(this);
  }

  private readonly panelDot = createDot();

  private readonly openCode = this.addStatusRow();
  private readonly codex = this.addStatusRow();
  private readonly claude = this.addStatusRow();
  private readonly lastCheck = this.addTextRow(TEXTS.notCheckedYet);

  private readonly claudeUsage: PopupMenu.PopupMenuItem;
  private readonly codexUsage: PopupMenu.PopupMenuItem;
  private readonly credits: PopupMenu.PopupMenuItem;
  private readonly start: PopupMenu.PopupBaseMenuItem;

  constructor({onCheck, onStart, onSettings}: IndicatorActions) {
    super(0.5, TEXTS.indicatorName);
    this.add_child(this.panelDot);

    this.addSeparator();
    this.claudeUsage = this.addTextRow(TEXTS.claudeUsageChecking);
    this.codexUsage = this.addTextRow(TEXTS.codexUsageChecking);
    this.credits = this.addTextRow(creditsText(null));

    this.addSeparator();
    this.popup.addAction(TEXTS.checkNow, onCheck);
    this.start = this.popup.addAction(TEXTS.startOpenCode, onStart);
    this.popup.addAction(TEXTS.settings, onSettings);

    this.setStatus(CHECKING);
  }

  setStatus(status: RemoteStatus): void {
    const active = lights(status);
    setDot(this.panelDot, active.openCode);
    setDot(this.openCode.dot, active.openCode);
    setDot(this.codex.dot, active.codex);
    setDot(this.claude.dot, active.claude);

    const texts = [
      openCodeText(status.openCode),
      codexRemoteText(status.codex),
      claudeRemoteText(status.claude),
    ];
    [this.openCode, this.codex, this.claude].forEach(({item}, index) => {
      item.label.text = texts[index];
    });
    this.accessible_name = texts.join(', ');

    this.start.visible = status.openCode === 'stopped';
    if (status.openCode !== 'checking')
      this.lastCheck.label.text = lastCheckText(
        GLib.DateTime.new_now_local().format('%H:%M:%S') ?? '',
      );
  }

  setClaudeUsage(text: string): void {
    this.claudeUsage.label.text = text;
  }

  setCodexUsage(text: string): void {
    this.codexUsage.label.text = text;
  }

  setCredits(text: string): void {
    this.credits.label.text = text;
  }

  /** The shell types the menu as possibly a placeholder, which this button never asks for. */
  private get popup(): PopupMenu.PopupMenu {
    return this.menu as PopupMenu.PopupMenu;
  }

  private addTextRow(text: string): PopupMenu.PopupMenuItem {
    const item = new PopupMenu.PopupMenuItem(text, {reactive: false});
    this.popup.addMenuItem(item);
    return item;
  }

  private addStatusRow() {
    const item = this.addTextRow('');
    const dot = createDot();
    item.insert_child_at_index(dot, 0);
    return {item, dot};
  }

  private addSeparator(): void {
    this.popup.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
  }
}
