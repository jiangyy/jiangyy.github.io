import { command, inputs, lines, natural, options, UsageError } from './io';

/** Shared head/tail implementation, retaining exact line endings. */
export function sliceCommand(name: 'head' | 'tail') {
  return command(name, `${name} [-n N | -c N | -N] [-qv] [FILE...]`, async (ctx, argv) => {
    // Historical -N is accepted only as the first option.
    const normalized = /^-\d+$/.test(argv[1] ?? '')
      ? [argv[0], '-n', argv[1].slice(1), ...argv.slice(2)] : argv;
    const args = options(normalized, 'n:c:qv');
    const [unit, value] = args.last('n', 'c') ?? ['n', '10'];
    const fromStart = name === 'tail' && value.startsWith('+');
    if (name === 'head' && /^[+-]/.test(value)) throw new UsageError(`invalid count: ${value}`);
    const n = natural(name === 'tail' ? value.replace(/^[+-]/, '') : value);
    const headerMode = args.last('q', 'v')?.[0];
    const headers = headerMode === 'v' || (headerMode !== 'q' && args.files.length > 1);
    const source = inputs(ctx, args.files, name);
    let first = true;
    for (const { name: label, text } of source.entries()) {
      if (headers) {
        if (!first) ctx.stdout.print('');
        ctx.stdout.print(`==> ${label} <==`);
      }
      first = false;
      const items = unit === 'c' ? new TextEncoder().encode(text) : lines(text);
      const start = name === 'head' ? 0 : fromStart ? Math.max(0, n - 1) : Math.max(0, items.length - n);
      const end = name === 'head' ? n : items.length;
      const selected = items.slice(start, end);
      ctx.stdout.write(selected instanceof Uint8Array ? new TextDecoder().decode(selected) : selected.join(''));
    }
    return source.failed ? 1 : 0;
  });
}
