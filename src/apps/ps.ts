import { command, natural, options, UsageError } from './io';
import { elapsedTime, type VirtualProcess } from '../shell/session';

const fields: Record<string, { title: string; value: (p: VirtualProcess) => string; numeric?: boolean }> = {
  pid: { title: 'PID', value: p => String(p.pid), numeric: true },
  ppid: { title: 'PPID', value: p => String(p.ppid), numeric: true },
  user: { title: 'USER', value: p => p.user },
  tty: { title: 'TTY', value: p => p.tty },
  stat: { title: 'STAT', value: p => p.state },
  etime: { title: 'ELAPSED', value: p => elapsedTime(p.elapsed) },
  time: { title: 'TIME', value: () => '-' }, // CPU accounting is unavailable.
  comm: { title: 'COMMAND', value: p => p.command },
  args: { title: 'COMMAND', value: p => p.args },
  cmd: { title: 'CMD', value: p => p.command },
};

export const ps = command('ps', 'ps [-Aef] [-p PID,...] [-P PPID,...] [-o FIELD,...] (virtual processes)', async (ctx, argv) => {
  const args = options(argv, 'Aefp:P:o:');
  if (args.files.length) throw new UsageError(`unexpected operand: ${args.files[0]}`);
  if (args.values('o').includes('HELP')) {
    ctx.stdout.print('Fields: ' + Object.keys(fields).join(', '));
    return 0;
  }
  const requested = args.values('o');
  const specs = requested.length ? requested.flatMap(v => v.split(',')) :
    (args.has('f') ? ['user', 'pid', 'ppid', 'tty', 'time', 'args'] : ['pid', 'tty', 'time', 'cmd']);
  const columns = specs.map(spec => {
    const equal = spec.indexOf('=');
    const key = (equal < 0 ? spec : spec.slice(0, equal)).toLowerCase();
    if (!fields[key]) throw new UsageError(`unsupported field: ${key || '(empty)'}`);
    return { ...fields[key], title: equal < 0 ? fields[key].title : spec.slice(equal + 1) };
  });
  const ids = (flag: string) => new Set(args.values(flag).flatMap(s => s.split(',')).map(natural));
  const pids = ids('p'), parents = ids('P');
  const all = args.has('A') || args.has('e');
  const processes = ctx.session.processes().filter(p => all || (!pids.size && !parents.size) || pids.has(p.pid) || parents.has(p.ppid));
  // Never allow command arguments or custom headers to inject terminal controls.
  const safe = (s: string) => s.replace(/[\x00-\x1f\x7f]/g, '?');
  const rows = processes.map(p => columns.map(c => safe(c.value(p))));
  if (columns.some(c => c.title)) rows.unshift(columns.map(c => safe(c.title)));
  const widths = columns.map((_, i) => Math.max(0, ...rows.map(row => [...row[i]].length)));
  for (const row of rows) {
    ctx.stdout.print(row.map((cell, i) => i === columns.length - 1 ? cell :
      columns[i].numeric ? cell.padStart(widths[i]) : cell.padEnd(widths[i])).join(' '));
  }
  return processes.length ? 0 : 1;
});
