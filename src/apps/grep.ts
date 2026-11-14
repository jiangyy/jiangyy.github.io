import { command, inputs, lines, natural, options, UsageError } from './io';

export const grep = command('grep', 'grep [-FivnxclLqHh] [-e TEXT]... [-m N] [TEXT] [FILE...]', async (ctx, argv) => {
  const args = options(argv, 'FivnxclLqHhe:m:');
  const patterns = args.values('e');
  if (!patterns.length) {
    const pattern = args.files.shift();
    if (pattern === undefined) throw new UsageError('missing search text (regex is not supported)');
    patterns.push(pattern);
  }
  // A newline-separated pattern operand represents multiple alternatives.
  const needles = patterns.flatMap(p => p.split('\n')).map(p => args.has('i') ? p.toLowerCase() : p);
  const limit = args.has('m') ? natural(args.values('m').at(-1)!) : Infinity;
  const filenameMode = args.last('H', 'h')?.[0];
  const prefixName = filenameMode === 'H' || (filenameMode !== 'h' && args.files.length > 1);
  const source = inputs(ctx, args.files, 'grep');
  let matched = false;
  for (const { name, text } of source.entries()) {
    let count = 0;
    let number = 0;
    for (const record of lines(text)) {
      if (count >= limit) break;
      number++;
      const line = record.endsWith('\n') ? record.slice(0, -1) : record;
      const haystack = args.has('i') ? line.toLowerCase() : line;
      const hit = needles.some(p => args.has('x') ? haystack === p : haystack.includes(p));
      if (hit === args.has('v')) continue;
      count++;
      matched = true;
      if (args.has('q')) return 0;
      if (!args.has('c') && !args.has('l') && !args.has('L')) {
        ctx.stdout.print((prefixName ? name + ':' : '') + (args.has('n') ? number + ':' : '') + line);
      }
    }
    if (args.has('q')) continue;
    if (args.has('l') || args.has('L')) {
      if (args.has('L') ? count === 0 : count > 0) ctx.stdout.print(name);
    } else if (args.has('c')) ctx.stdout.print((prefixName ? name + ':' : '') + count);
  }
  return source.failed ? 2 : matched ? 0 : 1;
});
