import { command, inputs, options } from './io';

export const cat = command('cat', 'cat [-etuv] [FILE...]', async (ctx, argv) => {
  const args = options(argv, 'etuv');
  const source = inputs(ctx, args.files, 'cat');
  for (const { text } of source.entries()) {
    if (!args.has('v')) {
      ctx.stdout.write(text.replace(/[\t\n]/g, c =>
        c === '\t' ? (args.has('t') ? '^I' : c) : (args.has('e') ? '$\n' : c)));
      continue;
    }
    // Toybox -v represents each non-ASCII UTF-8 byte using M- notation.
    let out = '';
    for (let byte of new TextEncoder().encode(text)) {
      if (byte > 127) { out += 'M-'; byte -= 128; }
      if (byte === 127) out += '^?';
      else if (byte === 10) out += args.has('e') ? '$\n' : '\n';
      else if (byte === 9) out += args.has('t') ? '^I' : '\t';
      else if (byte < 32) out += '^' + String.fromCharCode(byte + 64);
      else out += String.fromCharCode(byte);
    }
    ctx.stdout.write(out);
  }
  return source.failed ? 1 : 0;
});
