import { command, options, UsageError } from './io';
import { resolvePath } from '../shell/path';
import { isDir, isFile } from '../shell/vfs';

const trimSlashes = (path: string) => path.replace(/\/+$/, '') || (path.startsWith('/') ? '/' : '');
export const basename = command('basename', 'basename [-az] [-s SUFFIX] PATH [SUFFIX]', async (ctx, argv) => {
  const args = options(argv, 'azs:');
  const multiple = args.has('a') || args.has('s');
  if (!args.files.length || (!multiple && args.files.length > 2)) throw new UsageError('expected PATH and optional SUFFIX');
  const suffix = args.values('s').at(-1) ?? (!multiple ? args.files[1] : undefined);
  for (const path of multiple ? args.files : [args.files[0]]) {
    const clean = trimSlashes(path);
    let result = clean === '/' ? '/' : clean.slice(clean.lastIndexOf('/') + 1);
    if (suffix && result !== suffix && result.endsWith(suffix)) result = result.slice(0, -suffix.length);
    ctx.stdout.write(result + (args.has('z') ? '\0' : '\n'));
  }
  return 0;
});
export const dirname = command('dirname', 'dirname [-z] PATH...', async (ctx, argv) => {
  const args = options(argv, 'z');
  if (!args.files.length) throw new UsageError('missing path');
  for (const path of args.files) {
    const clean = trimSlashes(path), slash = clean.lastIndexOf('/');
    const result = slash < 0 ? '.' : clean.slice(0, slash).replace(/\/+$/, '') || '/';
    ctx.stdout.write(result + (args.has('z') ? '\0' : '\n'));
  }
  return 0;
});
export const realpath = command('realpath', 'realpath [-emqz] PATH...', async (ctx, argv) => {
  const args = options(argv, 'emqz');
  if (!args.files.length) throw new UsageError('missing path');
  const mode = args.last('e', 'm')?.[0];
  let failed = false;
  for (const path of args.files) {
    const slug = resolvePath(path, ctx.cwd), segments = slug.split('/');
    const parentsExist = segments.slice(0, -1).every((_, i) => isDir(segments.slice(0, i + 1).join('/'), ctx));
    const exists = isDir(slug, ctx) || isFile(slug, ctx);
    if (!path || (mode !== 'm' && (!parentsExist || (mode === 'e' && !exists) || (path.endsWith('/') && !isDir(slug, ctx))))) {
      failed = true;
      if (!args.has('q')) ctx.stderr.print(`realpath: ${path}: no such file or directory`);
    } else ctx.stdout.write('/' + slug + (args.has('z') ? '\0' : '\n'));
  }
  return failed ? 1 : 0;
});
