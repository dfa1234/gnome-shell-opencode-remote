import type {OpenCodeState} from '../opencode/state.js';

export interface RemoteStatus {
  readonly openCode: OpenCodeState;
  /** The status given by the Codex daemon. */
  readonly codex: string;
  /** Whether a session is active, or null before the first check. */
  readonly claude: boolean | null;
}

export const CHECKING: RemoteStatus = {openCode: 'checking', codex: 'checking…', claude: null};
export const FAILED: RemoteStatus = {openCode: 'error', codex: 'unknown', claude: false};

/** Which lights are green. The others are red. */
export const lights = ({openCode, codex, claude}: RemoteStatus) => ({
  openCode: openCode === 'reachable',
  codex: codex === 'connected',
  claude: claude === true,
});
