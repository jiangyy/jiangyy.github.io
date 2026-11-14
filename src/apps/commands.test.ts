import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Command, Context, StdOut } from '../shell/types';
import type { Document } from '../content/types';
import { cat } from './cat';
import { echo } from './echo';
import { ShellSession } from '../shell/session';
import { head } from './head';
import { tail } from './tail';
import { wc } from './wc';
import { grep } from './grep';
import { ls } from './ls';
import { find, glob } from './find';
import { childrenOf, isDir } from '../shell/vfs';
import { resolvePath } from '../shell/path';

const bodies: Record<string, string> = {
  a: 'Alpha\nbeta\nlast', b: '\n猫 café\n', empty: '',
  'dir/child': 'nested\n', 'dir/deeper/leaf': 'leaf\n',
  '.hidden': 'secret\n', '-dash': 'dash\n',
};
const docs: Document[] = Object.entries(bodies).map(([slug, body]) => ({ slug, body, title: slug, path: slug + '.md', kind: 'page', apps: [] }));
async function run(cmd: Command, args: string[] = [], stdin = '', cwd = '', fixtures = docs) {
  let stdout = '', stderr = '';
  const sink = (write: (s: string) => void): StdOut => ({ write, print: s => write(s + '\n') });
  const history: string[] = [];
  const ctx: Context = {
    history: { entries: () => [...history], add: s => { history.push(s); }, clear: () => { history.length = 0; }, remove: i => { history.splice(i, 1); } },
    term: { cols: 80, rows: 24 } as Context['term'],
    session: new ShellSession(),
    store: { all: () => fixtures, get: slug => fixtures.find(d => d.slug === slug), apps: () => [] },
    stdin, stdout: sink(s => { stdout += s; }), stderr: sink(s => { stderr += s; }),
    cwd, tty: false, resolve: () => undefined, list: () => [cat, ls],
    chdir: () => null,
    listDir: target => { const slug = resolvePath(target, cwd); return isDir(slug, ctx) ? childrenOf(slug, ctx) : null; },
  };
  const status = (await cmd.run(ctx, [cmd.name, ...args])) ?? 0;
  return { stdout, stderr, status };
}

test('cat reads raw files, stdin and relative paths without adding newlines', async () => {
  assert.equal((await run(cat, [], 'hello')).stdout, 'hello');
  assert.equal((await run(cat, ['a', '-', 'dir/child'], 'PIPE')).stdout, bodies.a + 'PIPEnested\n');
  assert.equal((await run(cat, ['../a'], '', 'dir')).stdout, bodies.a);
  assert.equal((await run(cat, ['--', '-dash'])).stdout, 'dash\n');
});
test('cat displays controls and preserves Toybox -e/-t semantics', async () => {
  assert.equal((await run(cat, ['-et'], 'a\tb\n\x01')).stdout, 'a^Ib$\n\x01');
  assert.equal((await run(cat, ['-v'], '\x01\x7fé')).stdout, '^A^?M-CM-)');
});
test('read failures go to stderr, later operands still work, directories differ from files', async () => {
  const result = await run(cat, ['missing', 'dir', 'empty', 'a']);
  assert.equal(result.stdout, bodies.a);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing: no such file/);
  assert.match(result.stderr, /dir: is a directory/);
});
test('head/tail handle zero, blank lines and unterminated final lines exactly', async () => {
  for (const cmd of [head, tail]) {
    assert.equal((await run(cmd, ['-n0'], 'one\ntwo')).stdout, '');
    assert.equal((await run(cmd, ['-n1'], '\n')).stdout, '\n');
    assert.equal((await run(cmd, [], '')).stdout, '');
  }
  assert.equal((await run(head, ['-1'], 'one\ntwo')).stdout, 'one\n');
  assert.equal((await run(tail, ['-n1'], 'one\ntwo')).stdout, 'two');
  assert.equal((await run(tail, ['-n', '+2'], 'one\ntwo\nthree')).stdout, 'two\nthree');
  assert.equal((await run(head, ['-c3'], '猫a')).stdout, '猫');
  assert.equal((await run(tail, ['-c', '+4'], '猫a')).stdout, 'a');
});
test('head/tail print multiple-input headers, respect -q and -v', async () => {
  assert.equal((await run(head, ['-n1', 'a', 'b'])).stdout, '==> a <==\nAlpha\n\n==> b <==\n\n');
  assert.equal((await run(head, ['-qn1', 'a', 'b'])).stdout, 'Alpha\n\n');
  assert.equal((await run(tail, ['-vn1'], 'x')).stdout, '==> (standard input) <==\nx');
});
test('wc counts UTF-8 bytes, Unicode characters, newline delimiters and display columns', async () => {
  assert.equal((await run(wc, [], '猫 café\n')).stdout, '1\t2\t10\n');
  assert.equal((await run(wc, ['-m'], '猫 café\n')).stdout, '7\n');
  assert.equal((await run(wc, ['-l'], 'unterminated')).stdout, '0\n');
  assert.equal((await run(wc, ['-L'], '猫\tx\ne\u0301')).stdout, '9\n');
  assert.equal((await run(wc, ['-l', 'a', 'b'])).stdout, '2 a\n2 b\n4 total\n');
  assert.equal((await run(wc, ['-m', '-c'], '猫')).stdout, '1\t3\n');
});
test('grep uses literal patterns including regex characters, empty strings, and alternatives', async () => {
  assert.equal((await run(grep, ['.'], 'a.b\naxb\n')).stdout, 'a.b\n');
  assert.equal((await run(grep, [''], '\nhello')).stdout, '\nhello\n');
  assert.equal((await run(grep, [''], '')).status, 1);
  assert.equal((await run(grep, ['-in', '-e', 'ALPHA', '-e', 'last', 'a'])).stdout, '1:Alpha\n3:last\n');
});
test('grep supports invert/exact, counts, prefixes, file lists, limits, and status', async () => {
  assert.equal((await run(grep, ['-vx', 'beta', 'a'])).stdout, 'Alpha\nlast\n');
  assert.equal((await run(grep, ['-c', 'a', 'a', 'b'])).stdout, 'a:3\nb:1\n');
  assert.equal((await run(grep, ['-Hn', '-m1', 'a', 'a'])).stdout, 'a:1:Alpha\n');
  assert.equal((await run(grep, ['-l', 'Alpha', 'a', 'b'])).stdout, 'a\n');
  assert.equal((await run(grep, ['-L', 'Alpha', 'a', 'b'])).stdout, 'b\n');
  assert.deepEqual(await run(grep, ['-q', 'Alpha', 'a']), { stdout: '', stderr: '', status: 0 });
  assert.equal((await run(grep, ['-m0', '', 'a'])).status, 1);
  assert.equal((await run(grep, ['x', 'missing'])).status, 2);
});
test('ls sorts files, hides dotfiles, supports -a/-A/-d/-F and emits no ANSI in pipes', async () => {
  const out = (await run(ls)).stdout;
  assert.equal(out, '-dash\na\nb\nbin\ndir\nempty\n');
  assert.equal((await run(ls, ['-dF', 'dir'])).stdout, 'dir/\n');
  assert.match((await run(ls, ['-a'])).stdout, /^-dash\n\.\n\.\.\n\.hidden\n/);
  assert.match((await run(ls, ['-A'])).stdout, /\.hidden\n/);
  assert.equal((await run(ls, ['-r', 'dir'])).stdout, 'deeper\nchild\n');
  assert.equal((await run(ls, ['-F', '/bin'])).stdout, 'cat*\nls*\n');
  assert.equal((await run(ls, ['empty'])).stdout, 'empty\n');
});
test('ls recursion and find share the nested virtual directory tree', async () => {
  assert.equal((await run(ls, ['-R', 'dir'])).stdout, 'dir:\nchild\ndeeper\n\ndir/deeper:\nleaf\n');
  assert.equal((await run(find, ['dir', '-type', 'f'])).stdout, 'dir/child\ndir/deeper/leaf\n');
  assert.equal((await run(find, ['dir', '-maxdepth', '0'])).stdout, 'dir\n');
  assert.equal((await run(find, ['dir', '-mindepth', '1', '-maxdepth', '1'])).stdout, 'dir/child\ndir/deeper\n');
  assert.equal((await run(find, ['dir', '-iname', 'L*', '-print0'])).stdout, 'dir/deeper/leaf\0');
  assert.equal((await run(find, ['.', '-empty'])).stdout, './empty\n');
  assert.ok(glob('*', '*literal'));
  assert.ok(glob('a[?]', 'a[x]'));
  assert.ok(!glob('a.b', 'axb'));
});
test('bad options and counts are errors, not silently ignored or interpreted as paths', async () => {
  for (const [cmd, args] of [
    [head, ['-n']], [tail, ['-n', '1x']], [wc, ['-z']], [ls, ['-z']],
    [grep, ['-E', '.']], [find, ['-type', 'z']], [find, ['-maxdepth', '-1']],
  ] as Array<[Command, string[]]>) {
    const result = await run(cmd, args);
    assert.notEqual(result.status, 0);
    assert.notEqual(result.stderr, '');
    assert.equal(result.stdout, '');
  }
});

test('ls long format reports raw UTF-8 sizes and honest virtual metadata', async () => {
  assert.equal((await run(ls, ['-l', 'b'])).stdout, '-r--r--r-- - - -     11 - b\n');
  assert.match((await run(ls, ['-ld', 'dir'])).stdout, /^dr-xr-xr-x - - -      - - dir\n$/);
  assert.equal((await run(ls, ['-l1', 'b'])).stdout, 'b\n');
  assert.match((await run(ls, ['-lh', 'b'])).stdout, /11 - b/);
  const big = { ...docs[0], slug: 'big', body: 'x'.repeat(2048) };
  assert.match((await run(ls, ['-lh', 'big'], '', '', [...docs, big])).stdout, /2\.0K - big/);
  assert.equal((await run(ls, ['-S', 'b', 'a', 'empty'])).stdout, 'a\nb\nempty\n');
});

test('echo preserves argument spacing, empty output, options and literal operands', async () => {
  assert.equal((await run(echo)).stdout, '\n');
  assert.equal((await run(echo, ['hello', 'world'])).stdout, 'hello world\n');
  assert.equal((await run(echo, ['-n', 'hello', ''])).stdout, 'hello ');
  assert.equal((await run(echo, ['--', '-n'])).stdout, '-n\n');
  assert.equal((await run(echo, ['-z', '-n'])).stdout, '-z -n\n');
  assert.equal((await run(echo, ['text', '-n'])).stdout, 'text -n\n');
});
test('echo handles escape modes, control characters and stop-output', async () => {
  assert.equal((await run(echo, ['a\\nb'])).stdout, 'a\\nb\n');
  assert.equal((await run(echo, ['-e', 'a\\nb\\t\\\\'])).stdout, 'a\nb\t\\\n');
  assert.equal((await run(echo, ['-en', '\\0101\\x42\\0'])).stdout, 'AB\0');
  assert.equal((await run(echo, ['-eE', 'a\\nb'])).stdout, 'a\\nb\n');
  assert.equal((await run(echo, ['-Ee', 'a\\nb'])).stdout, 'a\nb\n');
  assert.equal((await run(echo, ['-e', 'a\\cignored', 'also ignored'])).stdout, 'a');
  assert.equal((await run(echo, ['-e', '\\q\\xZ\\'])).stdout, '\\q\\xZ\\\n');
});
