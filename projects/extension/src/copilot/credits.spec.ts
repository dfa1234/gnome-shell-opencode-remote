import {describe, expect, it} from 'vitest';

import {parseCredits, thresholdAlert} from './credits.js';

const CREDITS = {used: 12408, reset: '2027-01-01'};

describe('parseCredits', () => {
  it('reads the credits and the reset date', () => {
    const answer = {
      quota_snapshots: {premium_interactions: {credits_used: 12408}},
      quota_reset_date: '2027-01-01',
    };
    expect(parseCredits(JSON.stringify(answer))).toEqual(CREDITS);
  });

  it('rejects an answer without a credit count', () => {
    expect(() => parseCredits('{"quota_snapshots": {}}')).toThrow('no credit count');
  });
});

describe('thresholdAlert', () => {
  it('alerts once the threshold is reached', () => {
    expect(thresholdAlert(CREDITS, 12000, '')).toEqual({
      key: '2027-01-01:12000',
      used: 12408,
      threshold: 12000,
    });
  });

  it('alerts again for another threshold or cycle', () => {
    expect(thresholdAlert(CREDITS, 12000, '2027-01-01:10000')).not.toBeNull();
    expect(thresholdAlert(CREDITS, 12000, '2026-12-01:12000')).not.toBeNull();
  });

  it.each([
    ['it was already shown', CREDITS, 12000, '2027-01-01:12000'],
    ['the threshold is off', CREDITS, 0, ''],
    ['the threshold is not reached', CREDITS, 20000, ''],
    ['the reading failed', {error: 'credits unavailable'}, 1, ''],
    ['nothing was read yet', null, 1, ''],
  ])('stays quiet when %s', (_case, reading, threshold, alertedKey) => {
    expect(thresholdAlert(reading, threshold, alertedKey)).toBeNull();
  });
});
