import {describe, expect, it} from 'vitest';

import {parseCodexUsage} from './usage-reply.js';

describe('parseCodexUsage', () => {
  it('reads the primary window and whether usage is allowed', () => {
    const reply = {
      rateLimits: {primary: {usedPercent: 100, resetsAt: 123}},
      ordinaryUsageAllowed: false,
    };
    expect(parseCodexUsage(reply)).toEqual({used: 100, reset: 123, allowed: false});
  });

  it('keeps what Codex does not say as null', () => {
    expect(parseCodexUsage({rateLimits: {primary: {usedPercent: 5}}})).toEqual({
      used: 5,
      reset: null,
      allowed: null,
    });
  });

  it.each([
    ['no reply', null],
    ['no limits', {}],
    ['a negative percentage', {rateLimits: {primary: {usedPercent: -1}}}],
    ['a percentage above 100', {rateLimits: {primary: {usedPercent: 101}}}],
  ])('rejects %s', (_case, reply) => {
    expect(() => parseCodexUsage(reply)).toThrow('Codex usage is unavailable');
  });
});
