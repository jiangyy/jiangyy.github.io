import { command } from './io';

export const echo = command('echo', 'echo [-nEe] [ARG...]', async (ctx, argv) => {
  let newline = true, escapes = false, i = 1;
  // Unlike file commands, echo treats unknown options as text and stops option
  // parsing at the first operand. Toybox also accepts -- as an option boundary.
  for (; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { i++; break; }
    if (!/^-[nEe]+$/.test(arg)) break;
    for (const flag of arg.slice(1)) {
      if (flag === 'n') newline = false;
      else escapes = flag === 'e';
    }
  }
  const text = argv.slice(i).join(' ');
  let output = '';
  const simple: Record<string, string> = {
    '\\': '\\', a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v',
  };
  for (let pos = 0; pos < text.length; pos++) {
    const c = text[pos];
    if (!escapes || c !== '\\' || pos + 1 === text.length) { output += c; continue; }
    const next = text[pos + 1];
    if (next === 'c') { newline = false; break; }
    if (simple[next] !== undefined) { output += simple[next]; pos++; continue; }
    if (next === '0' || next === 'x') {
      const rest = text.slice(pos + 2);
      const digits = rest.match(next === '0' ? /^[0-7]{0,3}/ : /^[\da-fA-F]{1,2}/)?.[0];
      if (digits !== undefined) {
        output += String.fromCodePoint(parseInt(digits || '0', next === '0' ? 8 : 16));
        pos += 1 + digits.length;
        continue;
      }
    }
    output += c; // Unknown escapes retain their backslash.
  }
  ctx.stdout.write(output + (newline ? '\n' : ''));
  return 0;
});
