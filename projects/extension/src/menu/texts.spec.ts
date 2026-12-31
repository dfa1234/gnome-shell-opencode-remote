import {describe, expect, it} from 'vitest';

import {
  claudeRemoteText,
  claudeUsageText,
  codexRemoteText,
  codexUsageText,
  creditsText,
  openCodeText,
  thresholdText,
} from './texts.js';

describe('remote access', () => {
  it('describes each service', () => {
    expect(openCodeText('reachable')).toBe('OpenCode: Reachable from your phone');
    expect(codexRemoteText('connected')).toBe('Codex Remote: connected');
  });

  it.each([
    [null, 'Claude Remote: Checking…'],
    [true, 'Claude Remote: Session active'],
    [false, 'Claude Remote: No session detected'],
  ])('describes a Claude session that is %s', (active, text) => {
    expect(claudeRemoteText(active)).toBe(text);
  });
});

describe('usage', () => {
  it('shows both Claude limits', () => {
    expect(claudeUsageText({used: 14, weeklyUsed: 4, reset: 'Dec 31, 3pm'})).toBe(
      'Claude (5h): 14% used, resets Dec 31, 3pm · weekly: 4%',
    );
  });

  it('shows the Codex reset only when it is known', () => {
    const usage = {used: 7, reset: null, allowed: null};
    expect(codexUsageText(usage, 'Dec 31, 16:30')).toBe('Codex: 7% used, resets Dec 31, 16:30');
    expect(codexUsageText(usage, null)).toBe('Codex: 7% used');
  });
});

describe('Copilot credits', () => {
  const credits = {used: 12408, reset: '2027-01-01'};

  it('shows the credits, with the threshold when there is one', () => {
    expect(creditsText(credits)).toBe('Copilot: 12,408 AI credits, resets 2027-01-01');
    expect(creditsText(credits, 150000)).toBe(
      'Copilot: 12,408 / 150,000 AI credits, resets 2027-01-01',
    );
  });

  it('shows a reading that is pending or failed', () => {
    expect(creditsText(null)).toBe('Copilot: Checking…');
    expect(creditsText({error: 'credits unavailable'})).toBe('Copilot: credits unavailable');
  });

  it('words the threshold alert', () => {
    expect(thresholdText({key: '', used: 12408, threshold: 12000})).toBe(
      '12,408 AI credits used. Your threshold is 12,000 AI credits.',
    );
  });
});
