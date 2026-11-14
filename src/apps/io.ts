import type { Command, Context } from '../shell/types';
import { resolvePath } from '../shell/path';
import { isDir, isFile } from '../shell/vfs';

export class UsageError extends Error {}

/** Small strict getopt-style parser: clusters, attached values, and --. */
export function options(argv: string[], spec: string) {
  const allowed = new Map<string, boolean>();
  for (let i = 0; i < spec.length; i++) {
    const key = spec[i];
    allowed.set(key, spec[i + 1] === ':');
    if (spec[i + 1] === ':') i++;
  }
  const opts: Array<[string, string]> = [];
  const files: string[] = [];
  let ended = false;
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (!ended && arg === '--') { ended = true; continue; }
    if (ended || arg === '-' || !arg.startsWith('-')) { files.push(arg); continue; }
    for (let j = 1; j < arg.length; j++) {
      const key = arg[j];
      if (!allowed.has(key)) throw new UsageError(`unknown option: ${arg}`);
      let value = '';
      if (allowed.get(key)) {
        value = arg.slice(j + 1) || argv[++i];
        if (value === undefined) throw new UsageError(`option -${key} requires an argument`);
        opts.push([key, value]);
        break;
      }
      opts.push([key, value]);
    }
  }
  return {
    opts, files,
    has: (key: string) => opts.some(([k]) => k === key),
    values: (key: string) => opts.filter(([k]) => k === key).map(([, v]) => v),
    last: (...keys: string[]) => opts.filter(([k]) => keys.includes(k)).at(-1),
  };
}

export function natural(value: string): number {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new UsageError(`invalid count: ${value}`);
  }
  return Number(value);
}

export function command(name: string, usage: string, run: Command['run']): Command {
  return {
    name, description: usage,
    async run(ctx, argv) {
      if (argv.length === 2 && argv[1] === '--help') {
        ctx.stdout.print(`usage: ${usage}`);
        return 0;
      }
      try { return await run(ctx, argv); }
      catch (error) {
        if (!(error instanceof UsageError)) throw error;
        ctx.stderr.print(`${name}: ${error.message}`);
        return name === 'grep' ? 2 : 1;
      }
    },
  };
}

/** Read raw document bytes-as-text. /bin entries have no readable source. */
export function readFile(ctx: Context, path: string): string {
  const slug = resolvePath(path, ctx.cwd);
  if (isDir(slug, ctx)) throw new UsageError(`${path}: is a directory`);
  const doc = ctx.store.get(slug);
  if (doc) return doc.body;
  throw new UsageError(`${path}: ${isFile(slug, ctx) ? 'executable source is unavailable' : 'no such file or directory'}`);
}

/** Iterate in operand order, reporting failures without contaminating pipes. */
export function inputs(ctx: Context, files: string[], name: string) {
  let failed = false;
  let consumed = false;
  function* entries() {
    for (const path of files.length ? files : ['-']) {
      try {
        const text = path === '-' ? (consumed ? '' : ctx.stdin) : readFile(ctx, path);
        if (path === '-') consumed = true;
        yield { name: path === '-' ? '(standard input)' : path, label: path, text };
      } catch (error) {
        if (!(error instanceof UsageError)) throw error;
        failed = true;
        ctx.stderr.print(`${name}: ${error.message}`);
      }
    }
  }
  return { entries, get failed() { return failed; } };
}

/** Preserve terminators and the final unterminated line, including blank input lines. */
export function lines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}
