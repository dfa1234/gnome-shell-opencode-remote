import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {SCHEMA} from './copilot.js';

export default class OpenCodeRemotePreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings(SCHEMA);
        const group = new Adw.PreferencesGroup({
            title: 'Copilot AI credits',
            description: 'Read from GitHub through the GitHub CLI, every 15 minutes.',
        });

        // Applied on Enter or with the button, not at each keystroke.
        const account = new Adw.EntryRow({
            title: 'GitHub account (empty: the active gh account)',
            text: settings.get_string('copilot-account'),
            show_apply_button: true,
        });
        account.connect('apply', () => settings.set_string('copilot-account', account.text.trim()));
        group.add(account);

        const threshold = Adw.SpinRow.new_with_range(0, 100000000, 1000);
        threshold.title = 'Monthly threshold';
        threshold.subtitle = 'AI credits. A notification is shown once per billing cycle. 0 turns it off.';
        settings.bind('copilot-threshold', threshold, 'value', Gio.SettingsBindFlags.DEFAULT);
        group.add(threshold);

        const page = new Adw.PreferencesPage();
        page.add(group);
        window.add(page);
    }
}
