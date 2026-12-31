export const SCHEMA = 'org.gnome.shell.extensions.opencode-remote';

/** The keys declared in `schemas/`. */
export const SETTINGS = {
  copilotAccount: 'copilot-account',
  copilotThreshold: 'copilot-threshold',
  /** Cycle and threshold of the last alert, written by the extension. */
  copilotAlerted: 'copilot-alerted',
  /** Whether the last known reading was over a limit, written by the extension. */
  claudeBlocked: 'claude-blocked',
  codexBlocked: 'codex-blocked',
} as const;
