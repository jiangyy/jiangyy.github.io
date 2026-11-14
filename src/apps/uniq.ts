import { command, inputs, natural, options, UsageError } from './io';
import { records } from './text';
export const uniq = command('uniq', 'uniq [-cduiz] [-f N] [-s N] [-w N] [FILE]', async (ctx, argv) => {
  const args = options(argv, 'cduizf:s:w:');
  if (args.files.length > 1) throw new UsageError('output files are not supported (read-only filesystem)');
  const number = (key: string, fallback: number) => args.has(key) ? natural(args.values(key).at(-1)!) : fallback;
  const skipFields = number('f', 0), skipChars = number('s', 0), width = number('w', Infinity);
  const key = (line: string) => {
    let offset = 0;
    for (let i = 0; i < skipFields && offset < line.length; i++) offset += line.slice(offset).match(/^[ \t]*[^ \t]*/)?.[0].length ?? 0;
    const result = [...line.slice(offset)].slice(skipChars, skipChars + width).join('');
    return args.has('i') ? result.toLowerCase() : result;
  };
  const source = inputs(ctx, args.files, 'uniq'), sep = args.has('z') ? '\0' : '\n';
  for (const input of source.entries()) {
    const rows = records(input.text, sep);
    for (let i = 0; i < rows.length;) {
      let end = i + 1;
      while (end < rows.length && key(rows[i]) === key(rows[end])) end++;
      const count = end - i;
      if ((!args.has('d') || count > 1) && (!args.has('u') || count === 1)) ctx.stdout.write((args.has('c') ? String(count).padStart(7) + ' ' : '') + rows[i] + sep);
      i = end;
    }
  }
  return source.failed ? 1 : 0;
});
