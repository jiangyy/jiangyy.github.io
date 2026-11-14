import { charWidth } from '../term/ansi';
import { command, inputs, options } from './io';

export const wc = command('wc', 'wc [-lwmcL] [FILE...]', async (ctx, argv) => {
  const args = options(argv, 'lwmcL');
  const wants = (key: string) => args.opts.length ? args.has(key) : 'lwc'.includes(key);
  const keys = ['l', 'w', 'm', 'c', 'L'].filter(wants);
  const total: Record<string, number> = { l: 0, w: 0, c: 0, m: 0, L: 0 };
  const source = inputs(ctx, args.files, 'wc');
  const emit = (counts: Record<string, number>, label: string) =>
    ctx.stdout.print(keys.map(k => counts[k]).join('\t') + (label ? ` ${label}` : ''));
  for (const { text, label } of source.entries()) {
    const counts = {
      l: (text.match(/\n/g) ?? []).length,
      w: text.match(/\S+/gu)?.length ?? 0,
      c: new TextEncoder().encode(text).length,
      m: [...text].length,
      L: 0,
    };
    let columns = 0;
    for (const ch of text) {
      if (ch === '\n' || ch === '\r') { counts.L = Math.max(counts.L, columns); columns = 0; }
      else if (ch === '\t') columns += 8 - columns % 8;
      else if (ch.codePointAt(0)! >= 32 && ch !== '\x7f') columns += charWidth(ch.codePointAt(0)!);
    }
    counts.L = Math.max(counts.L, columns);
    for (const key of ['l', 'w', 'c', 'm'] as const) total[key] += counts[key];
    total.L = Math.max(total.L, counts.L);
    emit(counts, args.files.length ? label : '');
  }
  if (args.files.length > 1) emit(total, 'total');
  return source.failed ? 1 : 0;
});
