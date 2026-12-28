import Gio from 'gi://Gio';
import {lights, State} from './probe.js';
import {codexStatus, claudeActive} from './remote.js';

for (const openCode of Object.values(State)) {
    for (const codex of ['connected', 'connecting', 'errored', 'disabled', 'unavailable']) {
        for (const claude of [true, false]) {
            const active = lights({openCode, codex, claude});
            if (active.openCode !== (openCode === 'reachable') ||
                active.codex !== (codex === 'connected') || active.claude !== claude)
                throw new Error(JSON.stringify({openCode, codex, claude}));
        }
    }
}

const cancel = new Gio.Cancellable();
if (await codexStatus(cancel, '/dev/null') !== 'unavailable' || await claudeActive(cancel, '/dev/null'))
    throw new Error('Missing services must fail closed');
print('All checks passed');
