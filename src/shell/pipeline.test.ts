import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePipeline } from './parser';

test('pipeline: quoted or escaped pipes stay literal', () => {
  assert.deepEqual(parsePipeline(`cat a | grep 'x|y' | grep \\|`), [['cat', 'a'], ['grep', 'x|y'], ['grep', '|']]);
  for (const line of ['| wc', 'cat |', 'cat || wc']) assert.throws(() => parsePipeline(line), /empty pipe/);
});
