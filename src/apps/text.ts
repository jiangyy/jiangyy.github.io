import { UsageError, natural } from './io';

export function records(text: string, separator = '\n'): string[] {
  if (!text) return [];
  const parts = text.split(separator);
  if (parts.at(-1) === '') parts.pop();
  return parts;
}

export function ranges(spec: string): Array<[number, number]> {
  const parts = spec.split(',');
  if (parts.length > 512) throw new UsageError('too many ranges');
  return parts.map(part => {
    const match = /^(\d+)(?:-(\d*))?$|^-(\d+)$/.exec(part);
    if (!match) throw new UsageError(`invalid range: ${part}`);
    const start = match[3] ? 1 : natural(match[1]);
    const end = match[3] ? natural(match[3]) : match[2] === '' ? Infinity : match[2] ? natural(match[2]) : start;
    if (start < 1 || end < start) throw new UsageError(`invalid range: ${part}`);
    return [start, end];
  });
}

export function unescapeText(text: string, bareOctal = false): { text: string; stopped: boolean } {
  let out = '';
  const simple: Record<string, string> = { a: '\x07', b: '\b', e: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\' };
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '\\' || i + 1 === text.length) { out += text[i]; continue; }
    const c = text[i + 1];
    if (c === 'c') return { text: out, stopped: true };
    if (simple[c] !== undefined) { out += simple[c]; i++; continue; }
    let digits: string | undefined;
    let consumed = 0, base = 8;
    if (c === 'x') { digits = text.slice(i + 2).match(/^[\da-fA-F]{1,2}/)?.[0]; consumed = 1; base = 16; }
    else if (!bareOctal && c === '0') { digits = text.slice(i + 2).match(/^[0-7]{0,3}/)?.[0]; consumed = 1; }
    else if (bareOctal) digits = text.slice(i + 1).match(/^[0-7]{1,3}/)?.[0];
    if (digits !== undefined) { out += String.fromCodePoint(parseInt(digits || '0', base)); i += consumed + digits.length; }
    else out += '\\';
  }
  return { text: out, stopped: false };
}
