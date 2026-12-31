import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {Indicator} from './menu/indicator.js';
import {Monitor} from './monitor.js';
import {SCHEMA} from './settings.js';

export default class OpenCodeRemoteExtension extends Extension {
  private indicator: Indicator | null = null;
  private monitor: Monitor | null = null;

  override enable(): void {
    this.indicator = new Indicator({
      onCheck: () => this.monitor?.checkNow(),
      onStart: () => this.monitor?.startServer(),
      onSettings: () => void this.openPreferences(),
    });
    Main.panel.addToStatusArea(this.uuid, this.indicator, 0, 'right');
    this.monitor = new Monitor(this.uuid, this.indicator, this.getSettings(SCHEMA));
  }

  override disable(): void {
    this.monitor?.destroy();
    this.monitor = null;
    this.indicator?.destroy();
    this.indicator = null;
  }
}
