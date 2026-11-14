import { command, natural, UsageError } from './io';
import { resolvePath } from '../shell/path';
import { childrenOf, isDir, isFile } from '../shell/vfs';

/** Match * and ? literally otherwise, using a linear-space wildcard matcher. */
export function glob(pattern: string, text: string): boolean {
  let p = 0, t = 0, star = -1, retry = 0;
  while (t < text.length) {
    if (pattern[p] === '?' || (pattern[p] !== '*' && pattern[p] === text[t])) { p++; t++; }
    else if (pattern[p] === '*') { star = p++; retry = t; }
    else if (star >= 0) { p = star + 1; t = ++retry; }
    else return false;
  }
  while (pattern[p] === '*') p++;
  return p === pattern.length;
}

export const find = command('find', 'find [PATH...] [-name GLOB] [-iname GLOB] [-path GLOB] [-type f|d] [-mindepth N] [-maxdepth N] [-empty] [-print|-print0]', async (ctx, argv) => {
  const roots: string[] = [];
  const filters: Array<(path: string, slug: string, dir: boolean) => boolean> = [];
  let min = 0, max = Infinity, terminator = '\n', expression = false;
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (!expression && !arg.startsWith('-')) { roots.push(arg); continue; }
    expression = true;
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`${arg} requires an argument`);
      return v;
    };
    if (['-name', '-iname', '-path', '-ipath'].includes(arg)) {
      const pattern = value();
      const insensitive = arg.startsWith('-i');
      filters.push((path) => {
        const candidate = arg.endsWith('name') ? path.split('/').pop() || '/' : path;
        return glob(insensitive ? pattern.toLowerCase() : pattern, insensitive ? candidate.toLowerCase() : candidate);
      });
    } else if (arg === '-type') {
      const type = value();
      if (type !== 'f' && type !== 'd') throw new UsageError(`unsupported file type: ${type}`);
      filters.push((_path, _slug, dir) => dir === (type === 'd'));
    } else if (arg === '-mindepth') min = natural(value());
    else if (arg === '-maxdepth') max = natural(value());
    else if (arg === '-print0') terminator = '\0';
    else if (arg === '-print') terminator = '\n';
    else if (arg === '-empty') filters.push((_path, slug, dir) =>
      dir ? childrenOf(slug, ctx).length === 0 : ctx.store.get(slug)?.body === '');
    else throw new UsageError(`unsupported expression: ${arg}`);
  }
  let failed = false;
  const visit = (path: string, slug: string, depth: number) => {
    const dir = isDir(slug, ctx);
    if (depth >= min && filters.every(test => test(path, slug, dir))) ctx.stdout.write(path + terminator);
    if (dir && depth < max) for (const child of childrenOf(slug, ctx)) {
      visit(`${path === '/' ? '' : path}/${child.name}`, resolvePath(child.name, slug), depth + 1);
    }
  };
  for (const root of roots.length ? roots : ['.']) {
    const slug = resolvePath(root, ctx.cwd);
    if (!isDir(slug, ctx) && !isFile(slug, ctx)) {
      ctx.stderr.print(`find: ${root}: no such file or directory`);
      failed = true;
      continue;
    }
    visit(root.replace(/\/+$/, '') || '/', slug, 0);
  }
  return failed ? 1 : 0;
});
