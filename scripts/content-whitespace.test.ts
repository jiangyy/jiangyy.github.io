import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDoc } from './build-content';

test('compiler preserves file whitespace and missing final newlines', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ghpage-whitespace-'));
  try {
    for (const source of ['', '\n', '# Team\n', '\n  # Team\nbody  \n\n', '# Team\nlast', '# Team\r\nbody\r\n']) {
      const file = join(dir, 'team.md');
      writeFileSync(file, source);
      assert.equal(buildDoc(file, dir).body, source);
    }
    const file = join(dir, 'macro.md');
    writeFileSync(file, '\n{{texify(e=mc^2)}}  \n\n');
    assert.equal(buildDoc(file, dir).body, '\ne=mc²  \n\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
