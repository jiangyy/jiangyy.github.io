import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine } from './parser';

test('parseLine: simple', () => {
  assert.deepEqual(parseLine('cat about'), ['cat', 'about']);
});

test('parseLine: preserves spaces inside quotes', () => {
  assert.deepEqual(parseLine('echo "hello world"'), ['echo', 'hello world']);
});

test('parseLine: collapses extra whitespace', () => {
  assert.deepEqual(parseLine('  ls   -a  '), ['ls', '-a']);
});

test('parseLine: empty input', () => {
  assert.deepEqual(parseLine(''), []);
});

test('parseLine: single quotes, empty arguments, concatenated quotes and escapes', () => {
  assert.deepEqual(parseLine(`grep '' 'a|b' "x y" a\\ b pre'post'`), ['grep', '', 'a|b', 'x y', 'a b', 'prepost']);
  assert.throws(() => parseLine("grep 'oops"), /unterminated quote/);
});
