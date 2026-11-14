import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command, Context, StdOut } from '../shell/types';
import { ShellSession } from '../shell/session';
import { ps } from './ps';
import { neofetch } from './neofetch';

async function run(cmd: Command, args: string[] = [], tty = false, cols = 80) {
  let stdout = '', stderr = '';
  const sink = (write: (s: string) => void): StdOut => ({ write, print: s => write(s + '\n') });
  const session = new ShellSession();
  const pid = session.begin([cmd.name, ...args]);
  const history: string[] = [];
  const ctx: Context = {
    history: { entries: () => [...history], add: s => { history.push(s); }, clear: () => { history.length = 0; }, remove: i => { history.splice(i, 1); } },
    term: { cols, rows: 24 } as Context['term'], session,
    store: { get: () => undefined, all: () => [], apps: () => [] },
    stdin: '', cwd: '', tty,
    stdout: sink(s => { stdout += s; }), stderr: sink(s => { stderr += s; }),
    resolve: () => undefined, list: () => [ps, neofetch], chdir: () => null, listDir: () => [],
  };
  const status = (await cmd.run(ctx, [cmd.name, ...args])) ?? 0;
  session.end(pid);
  return { stdout, stderr, status };
}

test('ps lists the live virtual shell and itself, and selects PID/PPID', async () => {
  const result = await run(ps);
  assert.match(result.stdout, /PID\s+TTY\s+TIME\s+CMD/);
  assert.match(result.stdout, /1\s+web\/0\s+-\s+ghpage-sh/);
  assert.match(result.stdout, /2\s+web\/0\s+-\s+ps/);
  assert.equal((await run(ps, ['-p', '1', '-o', 'pid=,comm='])).stdout, '1 ghpage-sh\n');
  assert.equal((await run(ps, ['-P1', '-o', 'pid=,comm='])).stdout, '2 ps\n');
  assert.equal((await run(ps, ['-p', '99'])).status, 1);
  assert.match((await run(ps, ['-ef'])).stdout, /USER\s+PID\s+PPID/);
});
test('ps supports custom headings and rejects invalid fields/selectors', async () => {
  assert.match((await run(ps, ['-o', 'pid=ID,etime=Age'])).stdout, /ID\s+Age/);
  for (const args of [['-p', 'oops'], ['-o', 'rss'], ['aux']]) {
    const result = await run(ps, args);
    assert.equal(result.status, 1);
    assert.notEqual(result.stderr, '');
  }
});
test('neofetch pipes plain information and avoids inventing host hardware', async () => {
  const result = await run(neofetch);
  assert.match(result.stdout, /OS: ghpage \(browser sandbox\)/);
  assert.match(result.stdout, /Terminal: xterm.js \/ 80 x 24/);
  assert.match(result.stdout, /Content: 2 commands, 0 documents/);
  assert.doesNotMatch(result.stdout, /\x1b|CPU:|Memory:|>_ jyy/);
  assert.equal(result.status, 0);
});
test('neofetch adapts the logo to terminal width and --off/--stdout', async () => {
  const wide = (await run(neofetch, [], true)).stdout;
  assert.match(wide, />_ jyy/);
  // Seven content lines plus exactly one blank line; don't trim away evidence.
  for (const output of [wide, (await run(neofetch)).stdout]) {
    const lines = output.split('\n');
    assert.equal(lines.length, 9);
    assert.deepEqual(lines.slice(-2), ['', '']);
    assert.ok(lines.slice(0, 7).every(line => line.length > 0));
  }
  assert.doesNotMatch((await run(neofetch, [], true, 30)).stdout, />_ jyy/);
  assert.doesNotMatch((await run(neofetch, ['--off'], true)).stdout, />_ jyy/);
  assert.doesNotMatch((await run(neofetch, ['--stdout'], true)).stdout, /\x1b|>_ jyy/);
  assert.equal((await run(neofetch, ['--unknown'])).status, 1);
});
