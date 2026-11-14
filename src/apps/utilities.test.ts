import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command, Context, StdOut } from '../shell/types';
import type { Document } from '../content/types';
import { ShellSession } from '../shell/session';
import { sort } from './sort';
import { uniq } from './uniq';
import { cut } from './cut';
import { tr } from './tr';
import { printf } from './printf';
import { basename, dirname, realpath } from './paths';
import { stat } from './stat';
import { du } from './du';
import { history } from './history';

const docs: Document[] = Object.entries({ 'dir/a': '猫\n', 'dir/b': 'hello\n', empty: '' }).map(([slug, body]) => ({ slug, body, title: slug, path: slug, kind: 'page', apps: [] }));
async function run(cmd: Command, args: string[] = [], stdin = '', initialHistory: string[] = []) {
  let stdout = '', stderr = '';
  const entries = [...initialHistory];
  const sink = (write: (s: string) => void): StdOut => ({ write, print: s => write(s + '\n') });
  const ctx: Context = {
    term: { cols: 80, rows: 24 } as Context['term'], session: new ShellSession(),
    store: { get: slug => docs.find(d => d.slug === slug), all: () => docs, apps: () => [] },
    history: { entries: () => [...entries], clear: () => { entries.length = 0; }, add: s => { entries.push(s); }, remove: i => { entries.splice(i, 1); } },
    stdin, cwd: '', tty: false, stdout: sink(s => { stdout += s; }), stderr: sink(s => { stderr += s; }),
    resolve: () => undefined, list: () => [sort], chdir: () => null, listDir: () => null,
  };
  const status = (await cmd.run(ctx, [cmd.name, ...args])) ?? 0;
  return { stdout, stderr, status, history: entries };
}

test('sort supports numeric precision, keys, stable order, reverse, unique and checking', async () => {
  assert.equal((await run(sort, ['-n'], '10\n2\n-1\n9007199254740993\n9007199254740992')).stdout, '-1\n2\n10\n9007199254740992\n9007199254740993\n');
  assert.equal((await run(sort, ['-ru'], 'a\nb\na\n')).stdout, 'b\na\n');
  assert.equal((await run(sort, ['-nt:', '-k2,2', '-s'], 'b:2\na:2\nc:1')).stdout, 'c:1\nb:2\na:2\n');
  assert.equal((await run(sort, ['-fu'], 'a\nA\nb')).stdout, 'a\nb\n');
  assert.equal((await run(sort, ['-C'], 'b\na')).status, 1);
  assert.match((await run(sort, ['-c'], 'b\na')).stderr, /line 2/);
  assert.equal((await run(sort, ['-z'], 'b\0a\0')).stdout, 'a\0b\0');
});
test('uniq groups adjacent lines only, with counts, filters and comparison fields', async () => {
  assert.equal((await run(uniq, [], 'a\na\nb\na')).stdout, 'a\nb\na\n');
  assert.equal((await run(uniq, ['-cd'], 'a\na\nb')).stdout, '      2 a\n');
  assert.equal((await run(uniq, ['-u'], 'a\na\nb')).stdout, 'b\n');
  assert.equal((await run(uniq, ['-i', '-f1'], 'one A\ntwo a\nthree B')).stdout, 'one A\nthree B\n');
  assert.equal((await run(uniq, ['-s1', '-w1'], 'xab\nyac\nzbd')).stdout, 'xab\nzbd\n');
  assert.equal((await run(uniq, [], '\n\n')).stdout, '\n');
});
test('cut merges selections, preserves empty fields, supports Unicode and byte ranges', async () => {
  assert.equal((await run(cut, ['-c', '3,1-2,2'], '猫abc')).stdout, '猫ab\n');
  assert.equal((await run(cut, ['-f', '2-', '-d:', '-O', '|'], 'a::c\nplain\n')).stdout, '|c\nplain\n');
  assert.equal((await run(cut, ['-sf2', '-d:'], 'plain\na:b')).stdout, 'b\n');
  assert.equal((await run(cut, ['-b1-3'], '猫a')).stdout, '猫\n');
  assert.equal((await run(cut, ['-c0'], 'text')).status, 1);
});
test('tr translates ranges/classes, deletes, complements and squeezes', async () => {
  assert.equal((await run(tr, ['a-z', 'A-Z'], 'Hi 猫!')).stdout, 'HI 猫!');
  assert.equal((await run(tr, ['[:lower:]', '[:upper:]'], 'abc123')).stdout, 'ABC123');
  assert.equal((await run(tr, ['-d', '0-9'], 'a12b3')).stdout, 'ab');
  assert.equal((await run(tr, ['-cd', '[:digit:]'], 'a1猫2\n')).stdout, '12');
  assert.equal((await run(tr, ['-s', '[:space:]'], 'a  b\n\nc')).stdout, 'a b\nc');
  assert.equal((await run(tr, ['-ds', '0-9', ' '], 'a 12  b')).stdout, 'a b');
  assert.equal((await run(tr, ['ab', 'x'], 'abbc')).stdout, 'xxxc');
  assert.equal((await run(tr, ['z-a', 'x'], '')).status, 1);
});
test('printf reuses formats, pads, formats numbers, supports escapes and adds no newline', async () => {
  assert.equal((await run(printf, ['%s:%04d\n', 'a', '2', 'b', '3'])).stdout, 'a:0002\nb:0003\n');
  assert.equal((await run(printf, ['%-5.2s|%+05d|%#x', 'hello', '12', '255'])).stdout, 'he   |+0012|0xff');
  assert.equal((await run(printf, ['%.2f %.1e', '1.25', '10'])).stdout, '1.25 1.0e+01');
  assert.equal((await run(printf, ['%b ignored', 'a\\cb'])).stdout, 'a');
  assert.equal((await run(printf, ['%s %d'])).stdout, ' 0');
  assert.equal((await run(printf, ['100%%\\n'])).stdout, '100%\n');
  assert.equal((await run(printf, ['%d', 'nope'])).status, 1);
});
test('path commands normalize slashes, suffixes, roots and validate virtual paths', async () => {
  assert.equal((await run(basename, ['/a/b.txt///', '.txt'])).stdout, 'b\n');
  assert.equal((await run(basename, ['-as', '.md', 'a.md', '/b.md'])).stdout, 'a\nb\n');
  assert.equal((await run(dirname, ['/a/b/', 'file', '/', ''])).stdout, '/a\n.\n/\n.\n');
  assert.equal((await run(realpath, ['-e', 'dir/../dir/a'])).stdout, '/dir/a\n');
  assert.equal((await run(realpath, ['dir/new'])).stdout, '/dir/new\n');
  assert.equal((await run(realpath, ['-e', 'dir/new'])).status, 1);
  assert.equal((await run(realpath, ['missing/new'])).status, 1);
  assert.equal((await run(realpath, ['-m', 'missing/../new'])).stdout, '/new\n');
});
test('stat and du use UTF-8 content size and do not invent filesystem metadata', async () => {
  assert.equal((await run(stat, ['-c', '%n %s %a %F %y', 'dir/a'])).stdout, 'dir/a 4 444 regular file -\n');
  assert.match((await run(stat, ['dir'])).stdout, /Size: -\s+Type: directory/);
  assert.equal((await run(du, ['-bs', 'dir'])).stdout, '10\tdir\n');
  assert.equal((await run(du, ['-bac', 'dir'])).stdout, '4\tdir/a\n6\tdir/b\n10\tdir\n10\ttotal\n');
  assert.equal((await run(du, ['-bk', '-s', 'dir'])).stdout, '1\tdir\n');
  assert.equal((await run(du, ['-b', '/bin'])).stdout, '0\t/bin\n');
  assert.equal((await run(stat, ['missing'])).status, 1);
});
test('history lists, limits, deletes, clears and appends without executing', async () => {
  const initial = ['echo one', 'echo two', 'history'];
  assert.equal((await run(history, ['2'], '', initial)).stdout, '    2  echo two\n    3  history\n');
  assert.deepEqual((await run(history, ['-d', '2'], '', initial)).history, ['echo one', 'history']);
  assert.deepEqual((await run(history, ['-c'], '', initial)).history, []);
  assert.deepEqual((await run(history, ['-s', 'echo', 'three'], '', initial)).history, [...initial, 'echo three']);
  assert.equal((await run(history, ['-d', '0'], '', initial)).status, 1);
});
