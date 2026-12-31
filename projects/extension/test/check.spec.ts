// Runs the built modules in GJS, the runtime of GNOME Shell, against a home directory of its own.
import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {promisify} from 'node:util';
import {afterEach, beforeEach, expect, it} from 'vitest';

const CHECK = resolve('dist/extension/check.js');

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'opencode-remote-'));
});

afterEach(() => rm(home, {recursive: true}));

async function check(): Promise<Record<string, unknown>> {
  const env = {PATH: process.env['PATH'], HOME: home};
  const {stdout} = await promisify(execFile)('gjs', ['-m', CHECK], {env, timeout: 20_000});
  return JSON.parse(stdout) as Record<string, unknown>;
}

async function writeSession(session: object): Promise<void> {
  const directory = join(home, '.claude', 'sessions');
  await mkdir(directory, {recursive: true});
  await writeFile(join(directory, `${process.pid}.json`), JSON.stringify(session));
}

async function ownStartTime(): Promise<string> {
  const stat = await readFile('/proc/self/stat', 'utf8');
  return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
}

it('reports every service as down when none is installed', async () => {
  expect(await check()).toMatchObject({
    openCode: 'stopped',
    codex: 'unavailable',
    claude: false,
    color: 'red',
  });
});

it('finds a live Claude session with a bridge', async () => {
  const procStart = await ownStartTime();
  await writeSession({pid: process.pid, procStart, bridgeSessionId: 'bridge'});
  expect(await check()).toMatchObject({claude: true});
});

it('ignores a Claude session whose process ID was reused', async () => {
  await writeSession({pid: process.pid, procStart: '1', bridgeSessionId: 'bridge'});
  expect(await check()).toMatchObject({claude: false});
});
