import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isClaudeAvailable, type ClaudeUsage} from './claude/usage-output.js';
import {readClaudeUsage} from './claude/usage.js';
import {readCodexUsage} from './codex/codex.js';
import type {CodexUsage} from './codex/usage-reply.js';
import {thresholdAlert, type CreditsReading} from './copilot/credits.js';
import {readCredits} from './copilot/github.js';
import type {Indicator} from './menu/indicator.js';
import {CHECKING, FAILED, lights} from './remote/status.js';
import {TEXTS, claudeUsageText, codexUsageText, creditsText, thresholdText} from './menu/texts.js';
import {readRemoteStatus} from './remote/read-status.js';
import {SETTINGS} from './settings.js';
import {createHttpSession} from './shared/http.js';
import {Poll} from './shared/poll.js';

const STATUS_INTERVAL_SECONDS = 60;
const USAGE_INTERVAL_SECONDS = 5 * 60;
// The credit count moves slowly: no need to ask GitHub every minute.
const CREDITS_INTERVAL_SECONDS = 15 * 60;
// The tunnel takes a few seconds to open once the server has started.
const CHECK_AFTER_START_SECONDS = 15;
const START_COMMAND = ['systemctl', '--user', 'start', 'opencode-remote.service'];

/** Runs the periodic checks and shows their results, from its creation until `destroy()`. */
export class Monitor {
  private readonly http = createHttpSession();
  private readonly settingsHandler: number;
  private lastCredits: CreditsReading | null = null;
  private startTimer: number | null = null;

  private readonly status = new Poll({
    intervalSeconds: STATUS_INTERVAL_SECONDS,
    read: (cancellable) => readRemoteStatus(this.http, cancellable),
    isReady: (status) => Object.values(lights(status)).every(Boolean),
    onResult: (status) => this.indicator.setStatus(status),
    onError: (error) => {
      this.indicator.setStatus(FAILED);
      this.logError('check failed', error);
    },
  });

  private readonly claudeUsage = new Poll({
    intervalSeconds: USAGE_INTERVAL_SECONDS,
    read: readClaudeUsage,
    isReady: () => true,
    onResult: (usage) => this.showClaudeUsage(usage),
    onError: (error) => {
      this.indicator.setClaudeUsage(TEXTS.claudeUsageUnavailable);
      this.logError('claude usage check failed', error);
    },
  });

  private readonly codexUsage = new Poll({
    intervalSeconds: USAGE_INTERVAL_SECONDS,
    read: readCodexUsage,
    isReady: () => true,
    onResult: (usage) => this.showCodexUsage(usage),
    onError: (error) => {
      this.indicator.setCodexUsage(TEXTS.codexUsageUnavailable);
      this.logError('codex usage check failed', error);
    },
  });

  private readonly credits = new Poll({
    intervalSeconds: CREDITS_INTERVAL_SECONDS,
    read: (cancellable) =>
      readCredits(this.http, this.settings.get_string(SETTINGS.copilotAccount), cancellable),
    isReady: (reading) => !('error' in reading),
    onResult: (reading) => {
      this.lastCredits = reading;
      this.showCredits();
    },
    onError: (error) => this.logError('credits check failed', error),
  });

  private readonly polls = [this.status, this.claudeUsage, this.codexUsage, this.credits];

  constructor(
    private readonly name: string,
    private readonly indicator: Indicator,
    private readonly settings: Gio.Settings,
  ) {
    this.settingsHandler = settings.connect('changed', (_settings, key) => {
      if (key === SETTINGS.copilotAccount) this.credits.restart();
      if (key === SETTINGS.copilotAccount || key === SETTINGS.copilotThreshold) this.showCredits();
    });
    this.checkNow();
  }

  checkNow(): void {
    this.polls.forEach((poll) => poll.refresh());
  }

  startServer(): void {
    try {
      Gio.Subprocess.new(START_COMMAND, Gio.SubprocessFlags.NONE);
    } catch (error) {
      Main.notifyError(TEXTS.notificationTitle, (error as Error).message);
      return;
    }

    this.indicator.setStatus(CHECKING);
    this.clearStartTimer();
    this.startTimer = GLib.timeout_add_seconds(
      GLib.PRIORITY_DEFAULT,
      CHECK_AFTER_START_SECONDS,
      () => {
        this.startTimer = null;
        this.status.refresh();
        return GLib.SOURCE_REMOVE;
      },
    );
  }

  destroy(): void {
    this.polls.forEach((poll) => poll.destroy());
    this.clearStartTimer();
    this.settings.disconnect(this.settingsHandler);
  }

  private showClaudeUsage(usage: ClaudeUsage): void {
    this.notifyRecovery(
      SETTINGS.claudeBlocked,
      isClaudeAvailable(usage),
      TEXTS.claudeAvailableAgain,
    );
    this.indicator.setClaudeUsage(claudeUsageText(usage));
  }

  private showCodexUsage(usage: CodexUsage): void {
    this.notifyRecovery(SETTINGS.codexBlocked, usage.allowed, TEXTS.codexAvailableAgain);
    const reset = usage.reset
      ? GLib.DateTime.new_from_unix_local(usage.reset)?.format('%b %d, %H:%M')
      : null;
    this.indicator.setCodexUsage(codexUsageText(usage, reset ?? null));
  }

  /**
   * Notifies when a limit that was reached is lifted. The state is stored because GNOME Shell
   * disables the extension while the screen is locked.
   */
  private notifyRecovery(key: string, available: boolean | null, message: string): void {
    if (available === null) return;
    if (available && this.settings.get_boolean(key)) Main.notify(TEXTS.notificationTitle, message);
    this.settings.set_boolean(key, !available);
  }

  /** Called after each reading and when a Copilot setting changes. */
  private showCredits(): void {
    const threshold = this.settings.get_int(SETTINGS.copilotThreshold);
    this.indicator.setCredits(creditsText(this.lastCredits, threshold));

    const alerted = this.settings.get_string(SETTINGS.copilotAlerted);
    const alert = thresholdAlert(this.lastCredits, threshold, alerted);
    if (!alert) return;
    Main.notify(TEXTS.thresholdTitle, thresholdText(alert));
    this.settings.set_string(SETTINGS.copilotAlerted, alert.key);
  }

  private clearStartTimer(): void {
    if (this.startTimer !== null) GLib.source_remove(this.startTimer);
    this.startTimer = null;
  }

  private logError(message: string, error: unknown): void {
    console.error(`${this.name}: ${message}`, error);
  }
}
