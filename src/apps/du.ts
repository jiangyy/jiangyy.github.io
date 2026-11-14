import { command, natural, options, UsageError } from './io';
import { resolvePath } from '../shell/path';
import { childrenOf } from '../shell/vfs';
import { metadata, humanSize } from './metadata';

export const du = command('du', 'du [-abchkmKs] [-d N] [PATH...] (stored content size)', async (ctx, argv) => {
  const args = options(argv, 'abchkmKsd:');
  const limit = args.has('s') ? 0 : args.has('d') ? natural(args.values('d').at(-1)!) : Infinity;
  const unit = args.last('b', 'h', 'k', 'm', 'K')?.[0] ?? 'k';
  const format = (size: number) => unit === 'h' ? humanSize(size) : String(unit === 'b' ? size : Math.ceil(size / (unit === 'm' ? 1048576 : unit === 'K' ? 512 : 1024)));
  let failed = false, total = 0;
  const visit = (path: string, slug: string, depth: number): number => {
    const m = metadata(ctx, slug, path);
    // This command totals document payloads only, not executable code or allocation.
    let size = m.size ?? 0;
    if (m.dir) for (const child of childrenOf(slug, ctx)) size += visit(`${path.replace(/\/$/, '')}/${child.name}`, resolvePath(child.name, slug), depth + 1);
    if (depth <= limit && (depth === 0 || m.dir || args.has('a'))) ctx.stdout.print(`${format(size)}\t${path}`);
    return size;
  };
  for (const path of args.files.length ? args.files : ['.']) {
    try { total += visit(path, resolvePath(path, ctx.cwd), 0); }
    catch (error) {
      if (!(error instanceof UsageError)) throw error;
      ctx.stderr.print(`du: ${error.message}`); failed = true;
    }
  }
  if (args.has('c')) ctx.stdout.print(`${format(total)}\ttotal`);
  return failed ? 1 : 0;
});
