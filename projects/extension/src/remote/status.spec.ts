import {expect, it} from 'vitest';

import {CHECKING, FAILED, lights} from './status.js';

const OFF = {openCode: false, codex: false, claude: false};

it('lights each service on its own', () => {
  const down = {openCode: 'stopped', codex: 'unavailable', claude: false} as const;
  expect(lights({...down, openCode: 'reachable'})).toEqual({...OFF, openCode: true});
  expect(lights({...down, codex: 'connected'})).toEqual({...OFF, codex: true});
  expect(lights({...down, claude: true})).toEqual({...OFF, claude: true});
});

it.each(['checking', 'error', 'no-tunnel', 'not-configured', 'stopped'] as const)(
  'keeps the OpenCode light red when it is %s',
  (openCode) => {
    expect(lights({...FAILED, openCode}).openCode).toBe(false);
  },
);

it.each(['connecting', 'errored', 'disabled', 'unavailable'])(
  'keeps the Codex light red when it is %s',
  (codex) => {
    expect(lights({...FAILED, codex}).codex).toBe(false);
  },
);

it('starts, and fails, with every light red', () => {
  expect(lights(CHECKING)).toEqual(OFF);
  expect(lights(FAILED)).toEqual(OFF);
});
