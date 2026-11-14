import { command, UsageError } from './io';
import { BOLD, RESET, fg256, displayWidth } from '../term/ansi';
import { elapsedTime } from '../shell/session';

const logo = [
  ' .------------. ',
  ' |            | ',
  ' |  >_ jyy    | ',
  ' |            | ',
  " '------------' ",
  '      |  |      ',
  '   ___|__|___   ',
];

export const neofetch = command('neofetch', 'neofetch [--off] [--stdout]', async (ctx, argv) => {
  for (const arg of argv.slice(1)) if (!['--off', '--stdout'].includes(arg)) throw new UsageError(`unknown option: ${arg}`);
  const plain = !ctx.tty || argv.includes('--stdout');
  const color = (s: string) => plain ? s : `${BOLD}${fg256(62)}${s}${RESET}`;
  const host = typeof location === 'undefined' ? 'local' : location.hostname || 'local';
  const title = `jyy@${host}`;
  const entries: Array<[string, string]> = [
    ['OS', 'ghpage (browser sandbox)'],
    ['Uptime', `${elapsedTime(ctx.session.uptime())} (this tab)`],
    ['Shell', 'ghpage-sh'],
    ['Terminal', `xterm.js / ${ctx.term.cols} x ${ctx.term.rows}`],
    ['Content', `${ctx.list().filter(c => !c.doc).length} commands, ${ctx.store.all().length} documents`],
  ];
  const info = [color(title), '-'.repeat(displayWidth(title)), ...entries.map(([key, value]) => `${color(key)}: ${value}`)];
  const infoWidth = Math.max(...[title, ...entries.map(([k, v]) => `${k}: ${v}`)].map(displayWidth));
  const withLogo = !plain && !argv.includes('--off') && ctx.term.cols >= 18 + infoWidth;
  const count = withLogo ? Math.max(info.length, logo.length) : info.length;
  for (let i = 0; i < count; i++) ctx.stdout.print((withLogo ? color((logo[i] ?? '').padEnd(16)) + '  ' : '') + (info[i] ?? ''));
  ctx.stdout.print('');
  return 0;
});
