import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SCHEMA, SETTINGS} from './settings.js';

const MAX_THRESHOLD = 100_000_000;
const THRESHOLD_STEP = 1000;

export default class OpenCodeRemotePreferences extends ExtensionPreferences {
  override async fillPreferencesWindow(window: Adw.PreferencesWindow): Promise<void> {
    const settings = this.getSettings(SCHEMA);
    const group = new Adw.PreferencesGroup({
      title: 'Copilot AI credits',
      description: 'Read from GitHub through the GitHub CLI, every 15 minutes.',
    });
    group.add(createAccountRow(settings));
    group.add(createThresholdRow(settings));

    const page = new Adw.PreferencesPage();
    page.add(group);
    window.add(page);
  }
}

/** Applied on Enter or with the button, not at each keystroke. */
function createAccountRow(settings: Gio.Settings): Adw.EntryRow {
  const row = new Adw.EntryRow({
    title: 'GitHub account (empty: the active gh account)',
    text: settings.get_string(SETTINGS.copilotAccount),
    show_apply_button: true,
  });
  row.connect('apply', () => settings.set_string(SETTINGS.copilotAccount, row.text.trim()));
  return row;
}

function createThresholdRow(settings: Gio.Settings): Adw.SpinRow {
  const row = Adw.SpinRow.new_with_range(0, MAX_THRESHOLD, THRESHOLD_STEP);
  row.title = 'Monthly threshold';
  row.subtitle = 'AI credits. A notification is shown once per billing cycle. 0 turns it off.';
  settings.bind(SETTINGS.copilotThreshold, row, 'value', Gio.SettingsBindFlags.DEFAULT);
  return row;
}
