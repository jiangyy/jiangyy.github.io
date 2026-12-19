import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Shell } from './shell';
import { createRegistry } from './registry';
import { builtinApps } from '../apps';
import type { TerminalPort } from '../term/types';
import type { Document } from '../content/types';

test('shell routes errors outside pipes, tracks status, and enters implicit directories', async () => {
  let output = '';
  const titles: string[] = [];
  let unsubscribed = false;
  const term: TerminalPort = {
    cols: 80, rows: 24,
    onShellData: () => () => { unsubscribed = true; },
    write: (s: string) => { output += s; },
    print: (s: string) => { output += s + '\n'; },
    clear: () => {},
    takeOver: () => { throw new Error('unused'); },
  };
  const docs: Document[] = [{ slug: 'dir/nested/file', body: 'one\ntwo\n', title: 'file', path: '', kind: 'page', apps: [] }];
  const registry = createRegistry();
  for (const cmd of builtinApps) registry.register(cmd);
  registry.register({ name: 'fail', description: 'test error cleanup', async run() { throw new Error('test failure'); } });
  const shell = new Shell({
    term, registry,
    store: { all: () => docs, get: slug => docs.find(d => d.slug === slug), apps: () => [] },
    onTitle: (t) => titles.push(t),
  });
  const loop = shell.start();
  const execute = async (line: string) => {
    output = '';
    shell.inject(line);
    await new Promise(resolve => setImmediate(resolve));
    return output;
  };
  const piped = await execute('cat missing dir/nested/file | wc -l');
  assert.match(piped, /cat: missing: no such file or directory\n2\n/);
  assert.equal(shell.lastExitStatus, 0);
  await execute('cd dir/nested');
  assert.equal(shell.lastExitStatus, 0);
  assert.match(await execute('pwd'), /\/dir\/nested\n/);
  assert.match(await execute('cat file | grep -n two'), /2:two\n/);
  await execute('grep not-here file');
  assert.equal(shell.lastExitStatus, 1);
  await execute('grep -E x file');
  assert.equal(shell.lastExitStatus, 2);
  assert.match(await execute("echo -e 'one\\ntwo' | wc -l"), /\n2\n/);
  assert.equal(shell.lastExitStatus, 0);
  await execute('fail');
  assert.equal(shell.lastExitStatus, 1);
  const processes = await execute('ps -o pid,ppid,comm');
  assert.match(processes, /1\s+0\s+ghpage-sh/);
  assert.match(processes, /\d+\s+1\s+ps/);
  assert.doesNotMatch(processes, /fail|echo|grep/);
  assert.match(await execute('ps | wc -l'), /\n3\n/);
  assert.match(await execute("printf '%s\\n' b a b | sort | uniq -c"), /1 a\n\s+2 b\n/);
  await execute('history -c');
  await execute('echo replay');
  assert.match(await execute('!!'), /replay\n/);
  assert.match(await execute('!1'), /replay\n/);
  assert.match(await execute('history 2'), /echo replay/);
  await execute('cat |');
  assert.equal(shell.lastExitStatus, 2);
  assert.match(await execute('less missing'), /less: missing: no such file/);
  assert.equal(shell.lastExitStatus, 1);
  assert.ok(titles.includes('~jyy: echo replay'));
  shell.dispose();
  await loop;
  assert.equal(unsubscribed, true);
});
