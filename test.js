import Gio from 'gi://Gio';
import {lights, State} from './probe.js';
import {codexStatus, claudeActive} from './remote.js';
import {parseClaudeUsage, parseCodexUsage, claudeAvailable, becameAvailable,
    claudeUsage, readCodexUsage} from './usage.js';
import {parseCredits, creditsLabel, thresholdAlert} from './copilot.js';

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

const blocked = parseClaudeUsage(`Current session: 100% used · 3h of 5h · resets Dec 30, 4:10pm (Asia/Jerusalem)
Current week (all models): 22% used · day 4 of 7 · resets Jan 2, 2027, 11pm (Asia/Jerusalem)`);
const available = parseClaudeUsage(`Current session: 15% used · 1h of 5h · resets Jan 1, 4pm (Asia/Jerusalem)
Current week (all models): 22% used · resets Jan 2, 2027, 11pm (Asia/Jerusalem)`);
if (blocked.reset !== 'Dec 30, 4:10pm (Asia/Jerusalem)' ||
    claudeAvailable(blocked) || !claudeAvailable(available) ||
    claudeAvailable({...available, weeklyUsed: 100}) ||
    !becameAvailable(false, true) || becameAvailable(null, true) || becameAvailable(true, true))
    throw new Error('Incorrect Claude limit or availability transition');

for (const text of ['', 'Current session: 0% used · resets tomorrow',
    `Showing last-known usage\nCurrent session: 0% used · resets tomorrow
Current week (all models): 0% used`]) {
    let failed = false;
    try { parseClaudeUsage(text); } catch { failed = true; }
    if (!failed)
        throw new Error('Incomplete or stale Claude usage must be rejected');
}
const codex = parseCodexUsage({rateLimits: {primary: {usedPercent: 100, resetsAt: 123}},
    ordinaryUsageAllowed: false});
if (codex.used !== 100 || codex.reset !== 123 || codex.allowed !== false)
    throw new Error('Incorrect Codex usage');
try {
    parseCodexUsage({rateLimits: {primary: {usedPercent: -1}}});
    throw new Error('Invalid Codex usage accepted');
} catch (error) {
    if (error.message === 'Invalid Codex usage accepted')
        throw error;
}

const answer = JSON.stringify({
    quota_snapshots: {premium_interactions: {credits_used: 12408}},
    quota_reset_date: '2027-01-01',
});
if (creditsLabel(parseCredits(answer)) !== 'Copilot: 12,408 AI credits, resets 2027-01-01' ||
    creditsLabel() !== 'Copilot: Checking…' || creditsLabel({error: 'credits unavailable'}) !== 'Copilot: credits unavailable')
    throw new Error('Copilot credits label');
const reading = parseCredits(answer);
if (creditsLabel(reading, 150000) !== 'Copilot: 12,408 / 150,000 AI credits, resets 2027-01-01')
    throw new Error('Copilot credits label with a threshold');
const alert = thresholdAlert(reading, 12000, '');
if (alert?.key !== '2027-01-01:12000' || thresholdAlert(reading, 12000, alert.key) ||
    thresholdAlert(reading, 0, '') || thresholdAlert(reading, 20000, '') || thresholdAlert({error: 'x'}, 1, ''))
    throw new Error('Copilot threshold alert');
let rejected = false;
try {
    parseCredits('{"quota_snapshots": {}}');
} catch {
    rejected = true;
}
if (!rejected)
    throw new Error('An answer without a credit count must be rejected');

if (ARGV.includes('--live')) {
    const results = await Promise.allSettled([claudeUsage(), readCodexUsage()]);
    print(JSON.stringify(results.map(result => result.status === 'rejected'
        ? {status: result.status, error: result.reason.message} : result)));
}
print('All checks passed');
