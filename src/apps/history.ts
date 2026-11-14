import { command, natural, options, UsageError } from './io';
export const history = {
  ...command('history', 'history [-c] [-d N] [N] | history -s COMMAND...', async (ctx, argv) => {
    if (argv[1] === '-s') {
      if (argv.length < 3) throw new UsageError('-s requires a command');
      ctx.history.add(argv.slice(2).join(' ')); return 0;
    }
    const args = options(argv, 'cd:');
    if (args.files.length > 1 || ((args.has('c') || args.has('d')) && args.files.length)) throw new UsageError('invalid arguments');
    if (args.has('c')) ctx.history.clear();
    for (const value of args.values('d')) {
      const index = natural(value);
      if (!index || index > ctx.history.entries().length) throw new UsageError(`no history entry: ${value}`);
      ctx.history.remove(index - 1);
    }
    if (args.has('c') || args.has('d')) return 0;
    const entries = ctx.history.entries(), count = args.files.length ? natural(args.files[0]) : entries.length;
    const start = Math.max(0, entries.length - count);
    for (let i = start; i < entries.length; i++) ctx.stdout.print(`${String(i + 1).padStart(5)}  ${entries[i]}`);
    return 0;
  }),
  builtin: true,
};
