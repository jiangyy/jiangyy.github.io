import { command, inputs, natural, options, UsageError } from './io';
import { records } from './text';
const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Compare ordinary decimal strings without losing precision to JS doubles. */
function numeric(a: string, b: string): number {
  const parse = (s: string) => {
    const m = /^\s*([+-]?)(\d*)(?:\.(\d*))?/.exec(s)!;
    const integer = m[2].replace(/^0+/, '') || '0';
    const fraction = (m[3] ?? '').replace(/0+$/, '');
    return { integer, fraction, sign: m[1] === '-' && (integer !== '0' || fraction) ? -1 : 1 };
  };
  const x = parse(a), y = parse(b);
  if (x.sign !== y.sign) return x.sign - y.sign;
  const width = Math.max(x.fraction.length, y.fraction.length);
  return x.sign * (x.integer.length - y.integer.length || lexical(x.integer, y.integer) || lexical(x.fraction.padEnd(width, '0'), y.fraction.padEnd(width, '0')));
}
export const sort = command('sort', 'sort [-nrufbsCc] [-k N[,M]] [-t CHAR] [-z] [FILE...]', async (ctx, argv) => {
  const args = options(argv, 'nrufbsCck:t:z');
  const delimiter = args.values('t').at(-1);
  if (delimiter !== undefined && [...delimiter].length !== 1) throw new UsageError('-t requires one character');
  const keys = args.values('k').map(spec => {
    const m = /^(\d+)(?:,(\d+))?$/.exec(spec);
    if (!m) throw new UsageError(`unsupported key: ${spec} (use N or N,M)`);
    const start = natural(m[1]), end = m[2] ? natural(m[2]) : Infinity;
    if (start < 1 || end < start) throw new UsageError(`invalid key: ${spec}`);
    return [start, end];
  });
  const normalize = (s: string) => {
    if (args.has('b')) s = s.replace(/^[ \t]+/, '');
    return args.has('f') ? s.toUpperCase() : s;
  };
  const keyCompare = (a: string, b: string) => {
    const compare = args.has('n') ? numeric : lexical;
    let result = 0;
    if (keys.length) {
      const fields = (s: string) => delimiter === undefined ? s.trimStart().split(/[ \t]+/) : s.split(delimiter);
      const x = fields(a), y = fields(b);
      for (const [start, end] of keys) {
        result = compare(normalize(x.slice(start - 1, end).join(delimiter ?? ' ')), normalize(y.slice(start - 1, end).join(delimiter ?? ' ')));
        if (result) break;
      }
    } else result = compare(normalize(a), normalize(b));
    return args.has('r') ? -result : result;
  };
  const compare = (a: string, b: string) => keyCompare(a, b) ||
    (args.has('s') || args.has('u') ? 0 : lexical(a, b) * (args.has('r') ? -1 : 1));
  const source = inputs(ctx, args.files, 'sort'), sep = args.has('z') ? '\0' : '\n';
  const all: string[] = [];
  for (const input of source.entries()) all.push(...records(input.text, sep));
  if (source.failed) return 2;
  if (args.has('c') || args.has('C')) {
    const bad = all.findIndex((line, i) => i > 0 && (compare(all[i - 1], line) > 0 || (args.has('u') && keyCompare(all[i - 1], line) === 0)));
    if (bad >= 0 && !args.has('C')) ctx.stderr.print(`sort: disorder at line ${bad + 1}: ${all[bad]}`);
    return bad >= 0 ? 1 : 0;
  }
  all.sort(compare);
  for (let i = 0; i < all.length; i++) if (!args.has('u') || i === 0 || keyCompare(all[i - 1], all[i])) ctx.stdout.write(all[i] + sep);
  return 0;
});
