import { test } from 'node:test';
import assert from 'node:assert/strict';
import headless from '@xterm/headless';
import { Shell } from './shell';
import { createRegistry } from './registry';
import { builtinApps } from '../apps';

Object.defineProperty(globalThis, 'document', { configurable: true, value: { title: '' } });
import type { Term } from '../term/term';

async function setup(cols = 12, rows = 8) {
  const terminal = new headless.Terminal({ cols, rows, allowProposedApi: true });
  let input: (data: string) => void = () => {};
  const term = {
    get cols() { return terminal.cols; }, get rows() { return terminal.rows; },
    onShellData(cb: (data: string) => void) { input = cb; return () => {}; },
    write(s: string) { terminal.write(s.replace(/(?<!\r)\n/g, '\r\n')); },
    print(s: string) { terminal.write((s + '\n').replace(/(?<!\r)\n/g, '\r\n')); },
  } as unknown as Term;
  const registry = createRegistry();
  for (const cmd of builtinApps) registry.register(cmd);
  const shell = new Shell({ term, registry, store: { all: () => [], get: () => undefined, apps: () => [] } });
  void shell.start();
  const flush = () => new Promise<void>(resolve => terminal.write('', resolve));
  await flush();
  return {
    terminal, shell, flush,
    async key(data: string) { input(data); await flush(); },
    lines() {
      const buffer = terminal.buffer.active;
      return Array.from({ length: buffer.length }, (_, i) => buffer.getLine(i)!.translateToString(true));
    },
    cursor() { return [terminal.buffer.active.cursorY, terminal.buffer.active.cursorX]; },
  };
}

test('typing across rows redraws in place, including the exact right edge', async () => {
  const h = await setup();
  try {
    for (const ch of 'abcdefghijklmnopqrst') await h.key(ch);
    assert.deepEqual(h.lines().slice(0, 3), ['jyy:/$ abcde', 'fghijklmnopq', 'rst']);
    assert.equal(h.lines().filter(line => line.includes('jyy:/$')).length, 1);
    await h.key('\x01'); // home after prompt
    await h.key('X');
    assert.deepEqual(h.lines().slice(0, 3), ['jyy:/$ Xabcd', 'efghijklmnop', 'qrst']);
    await h.key('\x05');
    await h.key('\x15');
    assert.equal(h.lines()[0], 'jyy:/$ ');
    assert.ok(h.lines().slice(1).every(line => line === ''));
  } finally { h.terminal.dispose(); }
});

test('wide characters wrap before the last cell, and arrows/delete cross rows', async () => {
  const h = await setup();
  try {
    await h.key('abcd猫xyz');
    assert.deepEqual(h.lines().slice(0, 2), ['jyy:/$ abcd', '猫xyz']);
    for (let i = 0; i < 4; i++) await h.key('\x1b[D');
    assert.deepEqual(h.cursor(), [1, 0]);
    await h.key('\x04'); // delete whole CJK character
    assert.deepEqual(h.lines().slice(0, 2), ['jyy:/$ abcdx', 'yz']);
    await h.key('\x0b'); // delete to end
    assert.equal(h.lines()[0], 'jyy:/$ abcd');
    assert.ok(h.lines().slice(1).every(line => line === ''));
  } finally { h.terminal.dispose(); }
});

test('input larger than the viewport remains editable without repeating into scrollback', async () => {
  const h = await setup(12, 3);
  try {
    await h.key('x'.repeat(100));
    for (let i = 0; i < 20; i++) await h.key('y');
    assert.equal(h.terminal.buffer.active.baseY, 0);
    await h.key('\x01');
    assert.equal(h.lines()[0], 'jyy:/$ xxxxx');
    await h.key('\x0b');
    assert.deepEqual(h.lines(), ['jyy:/$ ', '', '']);
  } finally { h.terminal.dispose(); }
});

test('submitting from the middle of a wrapped command and unterminated output preserve text', async () => {
  const h = await setup(20, 10);
  try {
    await h.key('echo abcdefghijklmnopqrstuvwxyz');
    await h.key('\x01');
    await h.key('\r');
    await new Promise(resolve => setImmediate(resolve));
    await h.flush();
    assert.deepEqual(h.lines().slice(0, 5), [
      'jyy:/$ echo abcdefgh', 'ijklmnopqrstuvwxyz',
      'abcdefghijklmnopqrst', 'uvwxyz', 'jyy:/$ ',
    ]);
    h.shell.inject('printf hello');
    await new Promise(resolve => setImmediate(resolve));
    await h.flush();
    assert.ok(h.lines().includes('hello'));
    assert.equal(h.lines().filter(line => line === 'jyy:/$ ').length, 1);
  } finally { h.terminal.dispose(); }
});
