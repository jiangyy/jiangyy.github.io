import { command, options, UsageError } from './io';

export const cd = {
  ...command('cd', 'cd [DIR]', async (ctx, argv) => {
    const args = options(argv, '');
    if (args.files.length > 1) throw new UsageError('too many arguments');
    const error = ctx.chdir(args.files[0] ?? '/');
    if (error) throw new UsageError(error);
    return 0;
  }),
  builtin: true,
};
