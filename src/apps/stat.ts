import { command, options, UsageError } from './io';
import { resolvePath } from '../shell/path';
import { metadata } from './metadata';
export const stat = command('stat', 'stat [-L] [-c FORMAT] FILE...', async (ctx, argv) => {
  const args = options(argv, 'Lc:');
  if (!args.files.length) throw new UsageError('missing file');
  const format = args.values('c').at(-1);
  let failed = false;
  for (const file of args.files) {
    try {
      const m = metadata(ctx, resolvePath(file, ctx.cwd), file);
      const fields: Record<string, string> = { n: file, N: `'${file}'`, s: m.size === undefined ? '-' : String(m.size), F: m.kind, A: m.mode, a: m.octal, m: '/', '%': '%' };
      // These properties do not exist in the browser's content-backed filesystem.
      for (const c of 'bBCdDfgGhiotuUxXyYzZ') fields[c] = '-';
      if (format !== undefined) ctx.stdout.print(format.replace(/%(.)/g, (_, key: string) => {
        if (fields[key] === undefined) throw new UsageError(`unsupported format: %${key}`);
        return fields[key];
      }));
      else ctx.stdout.print(`  File: ${file}\n  Size: ${fields.s}\tType: ${m.kind}\nAccess: (${m.octal}/${m.mode})\nOwner: -\tGroup: -\nModify: -`);
    } catch (error) {
      if (!(error instanceof UsageError)) throw error;
      ctx.stderr.print(`stat: ${error.message}`); failed = true;
    }
  }
  return failed ? 1 : 0;
});
