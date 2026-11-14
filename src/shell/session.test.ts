import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShellSession, elapsedTime } from './session';

test('virtual tasks have stable parents, monotonic IDs, and leave no exited entries', () => {
  const session = new ShellSession();
  const argv = ['/bin/echo', 'hello'];
  const first = session.begin(argv);
  argv[1] = 'changed';
  assert.equal(session.processes().find(p => p.pid === first)?.args, '/bin/echo hello');
  assert.equal(session.processes().find(p => p.pid === first)?.ppid, 1);
  session.end(first);
  const second = session.begin(['ps']);
  assert.ok(second > first);
  assert.deepEqual(session.processes().map(p => p.command), ['ghpage-sh', 'ps']);
  session.end(second);
  assert.equal(session.processes().length, 1);
  assert.ok(session.uptime() >= 0);
});
test('elapsed time formatting crosses hour and day boundaries', () => {
  assert.equal(elapsedTime(65), '01:05');
  assert.equal(elapsedTime(3661), '01:01:01');
  assert.equal(elapsedTime(90061), '1-01:01:01');
});
