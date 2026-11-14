import { command, options, UsageError } from './io';
import { unescapeText } from './text';
const sequence = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i));
const classes: Record<string, string[]> = {
  lower: sequence(97, 122), upper: sequence(65, 90), digit: sequence(48, 57),
  blank: [' ', '\t'], space: [...' \t\n\r\v\f'], cntrl: [...sequence(0, 31), '\x7f'],
  print: sequence(32, 126), graph: sequence(33, 126),
};
classes.alpha = [...classes.upper, ...classes.lower];
classes.alnum = [...classes.digit, ...classes.alpha];
classes.xdigit = [...classes.digit, ...'ABCDEFabcdef'];
classes.punct = classes.graph.filter(c => !classes.alnum.includes(c));
function expand(spec: string): string[] {
  const tokens: Array<{ char?: string; chars?: string[] }> = [];
  for (let i = 0; i < spec.length;) {
    if (spec.startsWith('[:', i)) {
      const end = spec.indexOf(':]', i + 2), name = spec.slice(i + 2, end);
      if (end < 0 || !classes[name]) throw new UsageError(`unknown character class: ${name}`);
      tokens.push({ chars: classes[name] }); i = end + 2;
    } else if (spec[i] === '\\') {
      const match = /^\\(?:[0-7]{1,3}|x[\da-fA-F]{1,2}|.)/s.exec(spec.slice(i));
      const raw = match?.[0] ?? '\\';
      if (raw === '\\c') throw new UsageError('unsupported escape in set: \\c');
      tokens.push({ chars: [...unescapeText(raw, true).text] }); i += raw.length;
    } else { const c = String.fromCodePoint(spec.codePointAt(i)!); tokens.push({ char: c }); i += c.length; }
  }
  const result: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const from = tokens[i].char ?? (tokens[i].chars?.length === 1 ? tokens[i].chars![0] : undefined);
    const to = tokens[i + 2]?.char ?? (tokens[i + 2]?.chars?.length === 1 ? tokens[i + 2].chars![0] : undefined);
    if (from !== undefined && tokens[i + 1]?.char === '-' && to !== undefined) {
      const a = from.codePointAt(0)!, b = to.codePointAt(0)!;
      if (a > b || b - a > 65535) throw new UsageError('invalid or excessively large range');
      result.push(...sequence(a, b)); i += 2;
    } else result.push(...(tokens[i].chars ?? [tokens[i].char!]));
  }
  return result;
}
export const tr = command('tr', 'tr [-cds] SET1 [SET2]', async (ctx, argv) => {
  const args = options(argv, 'cds');
  if (args.files.length < 1 || args.files.length > 2) throw new UsageError('expected SET1 and optional SET2');
  let first = expand(args.files[0]);
  const second = args.files.length === 2 ? expand(args.files[1]) : undefined;
  if (args.has('d') && second && !args.has('s')) throw new UsageError('SET2 with -d requires -s');
  if (!args.has('d') && !args.has('s') && !second) throw new UsageError('translation requires SET2');
  if (args.has('c')) { const selected = new Set(first); first = sequence(0, 255).filter(c => !selected.has(c)); }
  const selected = new Set(first), squeeze = new Set(second ?? first);
  if (!args.has('d') && second && !second.length) throw new UsageError('SET2 must not be empty');
  const mapping = new Map(first.map((c, i) => [c, second?.[Math.min(i, second.length - 1)] ?? c]));
  let output = '', previous: string | undefined;
  for (const c of ctx.stdin) {
    const included = selected.has(c) || (args.has('c') && c.codePointAt(0)! > 255);
    if (args.has('d') && included) continue;
    const translated = !args.has('d') && second && included ? mapping.get(c) ?? second.at(-1)! : c;
    if (!(args.has('s') && translated === previous && squeeze.has(translated))) output += translated;
    previous = translated;
  }
  ctx.stdout.write(output);
  return 0;
});
