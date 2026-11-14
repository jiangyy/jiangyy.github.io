import { command, options } from './io';
import { resolvePath } from '../shell/path';
import { childrenOf, isDir, isFile } from '../shell/vfs';
import { BOLD, RESET, fg256 } from '../term/ansi';

export const ls = command('ls', 'ls [-1aAdFhlprRS] [FILE...]', async (ctx, argv) => {
  const args = options(argv, '1aAdFhlprRS');
  const targets = args.files.length ? args.files : ['.'];
  let failed = false;
  let printed = false;
  const size = (slug: string): number | undefined => {
    const doc = ctx.store.get(slug);
    return doc ? new TextEncoder().encode(doc.body).length : undefined;
  };
  const sizeLabel = (slug: string) => {
    const bytes = size(slug);
    if (bytes === undefined) return '-';
    if (!args.has('h') || bytes < 1024) return String(bytes);
    const units = ['K', 'M', 'G', 'T'];
    let value = bytes / 1024, unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
    return (value < 10 ? value.toFixed(1) : value.toFixed(0)) + units[unit];
  };
  const long = args.last('l', '1')?.[0] === 'l';
  const sort = <T extends { name: string }>(entries: T[], base = ctx.cwd) => {
    entries.sort((a, b) => {
      const delta = args.has('S') ? (size(resolvePath(b.name, base)) ?? 0) - (size(resolvePath(a.name, base)) ?? 0) : 0;
      return delta || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    });
    return args.has('r') ? entries.reverse() : entries;
  };
  const show = (label: string, slug: string, dir: boolean) => {
    const suffix = dir && (args.has('p') || args.has('F')) ? '/' :
      args.has('F') && slug.startsWith('bin/') ? '*' : '';
    const text = label + suffix;
    const name = ctx.tty && dir ? `${BOLD}${fg256(62)}${text}${RESET}` : text;
    // Read-only virtual capabilities; links, owners and timestamps are unknown.
    const mode = dir ? 'dr-xr-xr-x' : slug.startsWith('bin/') ? '-r-xr-xr-x' : '-r--r--r--';
    ctx.stdout.print((long ? `${mode} - - - ${sizeLabel(slug).padStart(6)} - ` : '') + name);
    printed = true;
  };
  const directory = (path: string, slug: string, header: boolean) => {
    if (header) {
      if (printed) ctx.stdout.print('');
      ctx.stdout.print(`${path}:`);
      printed = true;
    }
    const entries = childrenOf(slug, ctx).filter(e => args.has('a') || args.has('A') || !e.name.startsWith('.'));
    if (args.has('a')) entries.push({ name: '.', dir: true }, { name: '..', dir: true });
    for (const e of sort(entries, slug)) show(e.name, resolvePath(e.name, slug), e.dir);
    if (args.has('R')) {
      for (const e of entries) if (e.dir && e.name !== '.' && e.name !== '..') {
        directory(`${path.replace(/\/$/, '')}/${e.name}`, resolvePath(e.name, slug), true);
      }
    }
  };
  const dirs: Array<{ path: string; slug: string }> = [];
  const entries = sort(targets.map(name => ({ name, slug: resolvePath(name, ctx.cwd) })));
  for (const { name, slug } of entries) {
    const dir = isDir(slug, ctx);
    if (!dir && !isFile(slug, ctx)) {
      ctx.stderr.print(`ls: ${name}: no such file or directory`);
      failed = true;
    } else if (dir && !args.has('d')) dirs.push({ path: name, slug });
    else show(name, slug, dir);
  }
  for (const { path, slug } of dirs) directory(path, slug, targets.length > 1 || args.has('R'));
  return failed ? 1 : 0;
});
