import type { Context } from '../shell/types';
import { isDir, isFile } from '../shell/vfs';
import { UsageError } from './io';

export function metadata(ctx: Context, slug: string, label = slug) {
  const dir = isDir(slug, ctx), file = isFile(slug, ctx);
  if (!dir && !file) throw new UsageError(`${label}: no such file or directory`);
  const body = ctx.store.get(slug)?.body;
  return {
    dir,
    size: body === undefined || dir ? undefined : new TextEncoder().encode(body).length,
    mode: dir ? 'dr-xr-xr-x' : slug.startsWith('bin/') ? '-r-xr-xr-x' : '-r--r--r--',
    octal: dir || slug.startsWith('bin/') ? '555' : '444',
    kind: dir ? 'directory' : slug.startsWith('bin/') ? 'virtual executable' : 'regular file',
  };
}
export function humanSize(bytes: number): string {
  if (bytes < 1024) return String(bytes);
  const units = ['K', 'M', 'G', 'T'];
  let n = bytes / 1024, unit = 0;
  while (n >= 1024 && unit < units.length - 1) { n /= 1024; unit++; }
  return (n < 10 ? n.toFixed(1) : n.toFixed(0)) + units[unit];
}
