import {describe, expect, it} from 'vitest';

import {isClaudeAvailable, parseClaudeUsage} from './usage-output.js';

const OUTPUT = `Current session: 15% used · 1h of 5h · resets Jan 1, 4pm (Asia/Jerusalem)
Current week (all models): 22% used · day 4 of 7 · resets Jan 2, 2027, 11pm (Asia/Jerusalem)`;

describe('parseClaudeUsage', () => {
  it('reads both limits and the session reset', () => {
    expect(parseClaudeUsage(OUTPUT)).toEqual({
      used: 15,
      weeklyUsed: 22,
      reset: 'Jan 1, 4pm (Asia/Jerusalem)',
    });
  });

  it('rejects an empty output', () => {
    expect(() => parseClaudeUsage('')).toThrow('missing limits');
  });

  it('rejects an output without the weekly limit', () => {
    expect(() => parseClaudeUsage('Current session: 0% used · resets tomorrow')).toThrow(
      'missing limits',
    );
  });

  it('rejects stale figures', () => {
    expect(() => parseClaudeUsage(`Showing last-known usage\n${OUTPUT}`)).toThrow('stale');
  });

  it('rejects a percentage above 100', () => {
    expect(() => parseClaudeUsage(OUTPUT.replace('15%', '101%'))).toThrow('invalid');
  });
});

describe('isClaudeAvailable', () => {
  it.each([
    {used: 15, weeklyUsed: 22, available: true},
    {used: 100, weeklyUsed: 22, available: false},
    {used: 15, weeklyUsed: 100, available: false},
  ])('is $available at $used% of the session and $weeklyUsed% of the week', (usage) => {
    expect(isClaudeAvailable({...usage, reset: ''})).toBe(usage.available);
  });
});
