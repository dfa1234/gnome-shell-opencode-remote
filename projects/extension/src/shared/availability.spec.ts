import {expect, it} from 'vitest';

import {AvailabilityTracker} from './availability.js';

const updates = (...values: (boolean | null)[]) => {
  const tracker = new AvailabilityTracker();
  return values.map((value) => tracker.update(value));
};

it('reports a recovery once', () => {
  expect(updates(false, true, true)).toEqual([false, true, false]);
});

it('does not report usage that was available from the start', () => {
  expect(updates(true)).toEqual([false]);
});

it('remembers a reached limit through unknown readings', () => {
  expect(updates(false, null, true)).toEqual([false, false, true]);
});
