import { command, inputs, options, UsageError } from './io';
import { ranges, records } from './text';
export const cut = command('cut', 'cut (-b LIST | -c LIST | -f LIST) [-d CHAR] [-O SEP] [-s] [FILE...]', async (ctx, argv) => {
  const args = options(argv, 'b:c:f:d:O:s');
  const modes = ['b', 'c', 'f'].filter(key => args.has(key));
  if (modes.length !== 1) throw new UsageError('choose exactly one of -b, -c, -f');
  const mode = modes[0], selection = args.values(mode).flatMap(ranges);
  const delimiter = args.values('d').at(-1) ?? '\t';
  if ([...delimiter].length !== 1) throw new UsageError('-d requires one character');
  if (mode !== 'f' && (args.has('d') || args.has('s'))) throw new UsageError('-d and -s require -f');
  const separator = args.values('O').at(-1) ?? (mode === 'f' ? delimiter : '');
  const chosen = (index: number) => selection.some(([lo, hi]) => index + 1 >= lo && index + 1 <= hi);
  const source = inputs(ctx, args.files, 'cut');
  for (const input of source.entries()) for (const line of records(input.text)) {
    if (mode === 'f' && !line.includes(delimiter)) {
      if (!args.has('s')) ctx.stdout.print(line);
    } else if (mode === 'b') {
      ctx.stdout.print(new TextDecoder().decode(new TextEncoder().encode(line).filter((_, i) => chosen(i))));
    } else {
      const items = mode === 'f' ? line.split(delimiter) : [...line];
      ctx.stdout.print(items.filter((_, i) => chosen(i)).join(separator));
    }
  }
  return source.failed ? 1 : 0;
});
