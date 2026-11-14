import { command, UsageError } from './io';
import { unescapeText } from './text';

export const printf = command('printf', 'printf FORMAT [ARG...]', async (ctx, argv) => {
  const operands = argv.slice(argv[1] === '--' ? 2 : 1);
  const format = operands.shift();
  if (format === undefined) throw new UsageError('missing format');
  let index = 0, stopped = false, output = '';
  const take = () => operands[index++] ?? '';
  const numeric = (text: string) => {
    if (text === '') return 0;
    if (text[0] === "'" || text[0] === '"') return text.codePointAt(1) ?? 0;
    const value = /^[+-]?0[0-7]+$/.test(text) ? (text.startsWith('-') ? -1 : 1) * parseInt(text.replace(/^[+-]/, ''), 8) : Number(text);
    if (!Number.isFinite(value)) throw new UsageError(`invalid number: ${text}`);
    return value;
  };
  do {
    const before = index;
    for (let pos = 0; pos < format.length && !stopped;) {
      if (format[pos] === '\\') {
        const token = format.slice(pos).match(/^\\(?:[0-7]{1,3}|x[\da-fA-F]{1,2}|.)/s)?.[0] ?? '\\';
        const decoded = unescapeText(token, true);
        output += decoded.text; stopped = decoded.stopped; pos += token.length; continue;
      }
      if (format[pos] !== '%') { output += format[pos++]; continue; }
      if (format[pos + 1] === '%') { output += '%'; pos += 2; continue; }
      const match = /^%([-+ 0#]*)(\d+|\*)?(?:\.(\d*|\*))?([scbdiuoxXfFeEgG])/.exec(format.slice(pos));
      if (!match) throw new UsageError(`unsupported format near ${format.slice(pos)}`);
      pos += match[0].length;
      const flags = match[1], kind = match[4];
      let width = match[2] === '*' ? Math.trunc(numeric(take())) : Number(match[2] ?? 0);
      const left = flags.includes('-') || width < 0; width = Math.abs(width);
      let precision = match[3] === '*' ? Math.trunc(numeric(take())) : match[3] === undefined ? undefined : Number(match[3]);
      if (precision !== undefined && precision < 0) precision = undefined;
      if (width > 10000 || (precision ?? 0) > 100) throw new UsageError('format width/precision too large');
      const value = take();
      let rendered: string, prefix = '';
      if ('scb'.includes(kind)) {
        const decoded = kind === 'b' ? unescapeText(value) : { text: kind === 'c' ? [...value][0] ?? '\0' : value, stopped: false };
        stopped = decoded.stopped;
        rendered = precision === undefined || kind === 'c' ? decoded.text : [...decoded.text].slice(0, precision).join('');
      } else {
        const n = numeric(value);
        if ('diuoxX'.includes(kind)) {
          if (!Number.isSafeInteger(Math.trunc(n))) throw new UsageError(`integer exceeds safe range: ${value}`);
          const integer = BigInt(Math.trunc(n));
          const unsigned = 'uoxX'.includes(kind);
          const magnitude = unsigned ? BigInt.asUintN(64, integer) : integer < 0 ? -integer : integer;
          const base = kind === 'o' ? 8 : 'xX'.includes(kind) ? 16 : 10;
          rendered = magnitude.toString(base);
          if (precision === 0 && magnitude === 0n) rendered = '';
          if (precision !== undefined) rendered = rendered.padStart(precision, '0');
          if (kind === 'X') rendered = rendered.toUpperCase();
          if (!unsigned) prefix = n < 0 ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
          if (flags.includes('#') && magnitude !== 0n && 'oxX'.includes(kind)) prefix = kind === 'o' ? (rendered.startsWith('0') ? '' : '0') : kind === 'x' ? '0x' : '0X';
        } else {
          prefix = n < 0 || Object.is(n, -0) ? '-' : flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '';
          const magnitude = Math.abs(n), p = precision ?? 6;
          rendered = 'fF'.includes(kind) ? magnitude.toFixed(p) : 'eE'.includes(kind) ? magnitude.toExponential(p) : magnitude.toPrecision(p || 1);
          rendered = rendered.replace(/e([+-])(\d)$/, 'e$10$2');
          if ('gG'.includes(kind) && !flags.includes('#')) rendered = rendered.replace(/(\.\d*?[1-9])0+(?=e|$)|\.0+(?=e|$)/g, '$1');
          if (flags.includes('#') && !rendered.includes('.')) rendered = rendered.replace(/(e|$)/, '.$1');
          if (kind === kind.toUpperCase()) rendered = rendered.toUpperCase();
        }
      }
      const pad = Math.max(0, width - [...prefix + rendered].length);
      if (left) output += prefix + rendered + ' '.repeat(pad);
      else if (flags.includes('0') && !'scb'.includes(kind) && (!'diuoxX'.includes(kind) || precision === undefined)) output += prefix + '0'.repeat(pad) + rendered;
      else output += ' '.repeat(pad) + prefix + rendered;
    }
    if (index === before) break;
  } while (index < operands.length && !stopped);
  ctx.stdout.write(output);
  return 0;
});
