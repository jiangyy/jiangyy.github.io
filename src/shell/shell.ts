// The REPL: prompt → line-edit user input → parse → run command (with pipes)
// → repeat. Owns the cwd, a tiny virtual FS view (/bin = commands, root = docs),
// and an in-line editor (history, cursor movement).
import type { TerminalPort } from '../term/types';
import type { ContentStore } from '../content/store';
import type { Context, DirEntry, Registry, StdOut } from './types';
import { parsePipeline } from './parser';
import { ShellSession } from './session';
import { LineEditorDisplay } from './line-editor';
import { isDir, childrenOf } from './vfs';
import { resolvePath } from './path';
import { prevClusterStart, nextClusterEnd } from '../term/ansi';

export interface ShellDeps {
  term: TerminalPort;
  registry: Registry;
  store: ContentStore;
  /** Command to run once on start (e.g. the homepage). */
  initialCommand?: string;
  /** Called whenever a non-empty command runs so the host can update window title, etc. */
  onTitle?: (title: string) => void;
}

/** Longest common prefix of a set of strings. */
function commonPrefix(arr: string[]): string {
  if (arr.length === 0) return '';
  let pre = arr[0];
  for (const w of arr) {
    while (!w.startsWith(pre)) pre = pre.slice(0, -1);
  }
  return pre;
}

export class Shell {
  private readonly term: TerminalPort;
  private readonly registry: Registry;
  private readonly store: ContentStore;
  private readonly initialCommand?: string;
  private readonly onTitle?: (title: string) => void;
  private session = new ShellSession();
  lastExitStatus = 0;
  private cwd = ''; // '' = root '/'
  private curPrompt = '';
  private inputDisplay = new LineEditorDisplay();
  private commandLineOpen = false;
  private buffer = '';
  private cursor = 0;
  private history: string[] = [];
  private histIdx = -1;
  private resolveLine?: (line: string | null) => void;
  private cleanups: Array<() => void> = [];
  private disposed = false;

  constructor(deps: ShellDeps) {
    this.term = deps.term;
    this.registry = deps.registry;
    this.store = deps.store;
    this.initialCommand = deps.initialCommand;
    this.onTitle = deps.onTitle;
  }

  /** Build the prompt from the current cwd ('/' at root, else /bin etc). */
  private promptFor(): { text: string; width: number } {
    const loc = '/' + this.cwd; // cwd is '' at root → '/'
    return {
      text: `\x1b[38;5;111mjyy\x1b[0m:\x1b[38;5;114m${loc}\x1b[0m\x1b[38;5;245m$\x1b[0m `,
      width: `jyy:${loc}$ `.length,
    };
  }

  /** Start the read/eval loop. Resolves when `dispose()` is called. */
  async start(): Promise<void> {
    this.cleanups.push(this.term.onShellData((d) => this.onData(d)));
    if (this.term.onShellResize) {
      this.cleanups.push(this.term.onShellResize(() => {
        if (!this.resolveLine || this.disposed) return;
        this.redraw();
      }));
    }
    if (this.initialCommand) {
      const { text } = this.promptFor();
      this.term.write(text + this.initialCommand + '\r\n');
      await this.execute(this.initialCommand);
    }
    while (!this.disposed) {
      this.buffer = '';
      this.cursor = 0;
      this.histIdx = -1;
      if (this.commandLineOpen) this.term.write('\r\n');
      this.commandLineOpen = false;
      this.curPrompt = this.promptFor().text;
      this.inputDisplay.reset();
      this.redraw();
      const line = await this.readLine();
      if (line === null || this.disposed) break;
      await this.execute(line);
    }
  }

  /** Stop the REPL loop and release terminal listeners. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.cleanups) off();
    this.cleanups = [];
    const r = this.resolveLine;
    this.resolveLine = undefined;
    r?.(null);
  }

  /** Run a command string exactly as if the user typed it (used by buttons). */
  inject(command: string): void {
    if (!this.resolveLine) return;
    this.buffer = command;
    this.cursor = command.length;
    this.redraw();
    this.term.write('\r\n');
    const r = this.resolveLine;
    this.resolveLine = undefined;
    r(command);
  }

  private readLine(): Promise<string | null> {
    return new Promise<string | null>((resolve) => {
      this.resolveLine = resolve;
    });
  }

  // ---- virtual FS view ----
  private get fs() {
    return { store: this.store, list: () => this.registry.list() };
  }

  private chdir(target: string): string | null {
    const p = resolvePath(target, this.cwd);
    if (isDir(p, this.fs)) {
      this.cwd = p;
      return null;
    }
    return `${target}: not a directory`;
  }

  private listDir(target: string): DirEntry[] | null {
    const p = resolvePath(target, this.cwd);
    return isDir(p, this.fs) ? childrenOf(p, this.fs) : null;
  }

  /** Execute a (possibly piped) command line. */
  private async execute(line: string): Promise<void> {
    let trimmed = line.trim();
    if (!trimmed) return;
    if (/^!(?:!|[0-9]+)$/.test(trimmed)) {
      const entry = trimmed === '!!' ? this.history.at(-1) : this.history[Number(trimmed.slice(1)) - 1];
      if (entry === undefined || /^!(?:!|[0-9]+)$/.test(entry)) {
        this.term.print(`history: ${trimmed}: entry unavailable`);
        this.lastExitStatus = 1;
        return;
      }
      trimmed = entry;
      this.term.print(trimmed);
    }
    this.history.push(trimmed);

    let segments: string[][];
    try { segments = parsePipeline(trimmed); }
    catch (error) {
      this.term.print(`sh: ${error instanceof Error ? error.message : String(error)}`);
      this.lastExitStatus = 2;
      return;
    }
    this.onTitle?.(`~jyy: ${trimmed}`);
    let stdin = '';
    for (let i = 0; i < segments.length; i++) {
      const argv = segments[i];
      const name = argv[0];
      const p = resolvePath(name, this.cwd);
      // /bin commands resolve by bare name (PATH) or by path; docs live at root.
      const cmd =
        this.registry.get(name) ??
        this.registry.get(p) ??
        (p.startsWith('bin/') ? this.registry.get(p.slice(4)) : undefined);
      if (!cmd) {
        this.lastExitStatus = 127;
        this.term.print(`command not found: ${name} — try help`);
        return;
      }

      const isLast = i === segments.length - 1;
      let buffer = '';
      const terminalWrite = (s: string) => {
        if (s) this.commandLineOpen = !s.endsWith('\n');
        this.term.write(s);
      };
      const stdout: StdOut = isLast
        ? { write: terminalWrite, print: s => terminalWrite(s + '\n') }
        : { write: (s) => void (buffer += s), print: (s) => void (buffer += s + '\n') };

      const ctx: Context = {
        term: this.term,
        session: this.session,
        history: {
          entries: () => [...this.history],
          add: command => { this.history.push(command); },
          clear: () => { this.history = []; },
          remove: index => { this.history.splice(index, 1); },
        },
        store: this.store,
        stdin,
        stdout,
        stderr: { write: terminalWrite, print: s => terminalWrite(s + '\n') },
        tty: isLast,
        cwd: this.cwd,
        resolve: (n: string) => this.registry.get(n),
        list: () => this.registry.list(),
        chdir: (t: string) => this.chdir(t),
        listDir: (t: string) => this.listDir(t),
      };

      const pid = this.session.begin(argv);
      try {
        this.lastExitStatus = (await cmd.run(ctx, argv)) ?? 0;
      } catch (e) {
        this.lastExitStatus = 1;
        this.term.print(`error: ${String(e)}`);
        return;
      } finally {
        this.session.end(pid);
      }
      stdin = buffer;
    }
  }

  // ---- inline line editor ----
  private onData(d: string): void {
    if (!this.resolveLine) return;
    switch (d) {
      case '\r':
      case '\n': {
        const line = this.buffer;
        this.cursor = this.buffer.length;
        this.gotoCursor();
        this.term.write('\r\n');
        const r = this.resolveLine;
        this.resolveLine = undefined;
        r(line);
        break;
      }
      case '\x7f':
      case '\b': {
        if (this.cursor > 0) {
          // Delete the whole grapheme cluster to the left (so a ZWJ emoji like
          // 👨‍👩‍👧 vanishes in one keystroke, not codepoint-by-codepoint).
          const cut = prevClusterStart(this.buffer, this.cursor);
          this.buffer = this.buffer.slice(0, cut) + this.buffer.slice(this.cursor);
          this.cursor = cut;
          this.redraw();
        }
        break;
      }
      case '\x1b[A':
      case '\x1bOA':
      case '\x10': // Ctrl-P
        this.histMove('up');
        break;
      case '\x1b[B':
      case '\x1bOB':
      case '\x0e': // Ctrl-N
        this.histMove('down');
        break;
      case '\x1b[C':
      case '\x06': // Ctrl-F
        if (this.cursor < this.buffer.length) {
          this.cursor = nextClusterEnd(this.buffer, this.cursor);
          this.gotoCursor();
        }
        break;
      case '\x1b[D':
      case '\x02': // Ctrl-B
        if (this.cursor > 0) {
          this.cursor = prevClusterStart(this.buffer, this.cursor);
          this.gotoCursor();
        }
        break;
      case '\x01': // Ctrl-A
        this.cursor = 0;
        this.gotoCursor();
        break;
      case '\x05': // Ctrl-E
        this.cursor = this.buffer.length;
        this.gotoCursor();
        break;
      case '\x0b': // Ctrl-K
        this.buffer = this.buffer.slice(0, this.cursor);
        this.redraw();
        break;
      case '\x15': // Ctrl-U
        this.buffer = this.buffer.slice(this.cursor);
        this.cursor = 0;
        this.redraw();
        break;
      case '\x17': {
        // Ctrl-W
        let i = this.cursor;
        while (i > 0 && /\s/.test(this.buffer[i - 1])) i--;
        while (i > 0 && !/\s/.test(this.buffer[i - 1])) i--;
        this.buffer = this.buffer.slice(0, i) + this.buffer.slice(this.cursor);
        this.cursor = i;
        this.redraw();
        break;
      }
      case '\x04': // Ctrl-D
        // At an empty prompt, Ctrl-D is "logout": reset cwd and re-run `index`
        // (the homepage) — always, regardless of which page first loaded. With
        // text present it deletes the grapheme cluster to the right, like a shell.
        if (this.buffer.length === 0) {
          this.cwd = '';
          const r = this.resolveLine;
          this.resolveLine = undefined;
          r?.('index');
          return;
        }
        if (this.cursor < this.buffer.length) {
          // Delete the whole grapheme cluster to the right (don't split an emoji).
          const end = nextClusterEnd(this.buffer, this.cursor);
          this.buffer = this.buffer.slice(0, this.cursor) + this.buffer.slice(end);
          this.redraw();
        }
        break;
      case '\x0c': {
        // Ctrl-L
        this.term.write('\x1b[2J\x1b[3J\x1b[H');
        this.inputDisplay.reset();
        this.redraw();
        break;
      }
      case '\x03': // Ctrl-C
        this.cursor = this.buffer.length;
        this.gotoCursor();
        this.term.write('^C\r\n');
        if (this.resolveLine) {
          const r = this.resolveLine;
          this.resolveLine = undefined;
          r('');
        }
        break;
      case '\t': // Tab — complete the current word from the cwd
        this.complete();
        break;
      default:
        if (d.length >= 1 && !/[\x00-\x1f\x7f]/.test(d)) {
          this.buffer = this.buffer.slice(0, this.cursor) + d + this.buffer.slice(this.cursor);
          this.cursor += d.length;
          this.redraw();
        }
    }
  }

  private histMove(dir: 'up' | 'down'): void {
    const n = this.history.length;
    if (n === 0) return;
    if (dir === 'up') {
      this.histIdx = this.histIdx === -1 ? n - 1 : Math.max(0, this.histIdx - 1);
    } else {
      if (this.histIdx === -1) return;
      this.histIdx++;
      if (this.histIdx >= n) this.histIdx = -1;
    }
    const entry = this.histIdx === -1 ? '' : this.history[this.histIdx];
    this.buffer = entry;
    this.cursor = entry.length;
    this.redraw();
  }

  /** Tab-complete the word at the cursor using cwd entries (and /bin commands
   *  for the first word). */
  private complete(): void {
    const before = this.buffer.slice(0, this.cursor);
    const wordStart = before.lastIndexOf(' ') + 1;
    const prefix = before.slice(wordStart);
    const isFirstWord = wordStart === 0;

    const entries = this.listDir('.') ?? [];
    const names = new Set<string>();
    const dirs = new Set<string>();
    for (const e of entries) {
      names.add(e.name);
      if (e.dir) dirs.add(e.name);
    }
    if (isFirstWord) {
      for (const c of this.registry.list()) names.add(c.name);
    }
    const matches = [...names].filter((n) => n.startsWith(prefix)).sort();
    if (matches.length === 0) {
      this.term.write('\x07'); // bell
      return;
    }
    if (matches.length === 1) {
      const m = matches[0];
      this.replaceWord(wordStart, m + (dirs.has(m) ? '/' : ' '));
      return;
    }
    const lcp = commonPrefix(matches);
    if (lcp.length > prefix.length) {
      this.replaceWord(wordStart, lcp);
      return;
    }
    // ambiguous with no further shared prefix — list candidates on a new line
    const cursor = this.cursor;
    this.cursor = this.buffer.length;
    this.gotoCursor();
    this.term.write('\r\n' + matches.join('  ') + '\r\n');
    this.inputDisplay.reset();
    this.cursor = cursor;
    this.redraw();
  }

  private replaceWord(wordStart: number, replacement: string): void {
    this.buffer = this.buffer.slice(0, wordStart) + replacement + this.buffer.slice(this.cursor);
    this.cursor = wordStart + replacement.length;
    this.redraw();
  }

  private redraw(): void {
    this.term.write(this.inputDisplay.render(
      this.curPrompt, this.buffer, this.cursor, this.term.cols, this.term.rows,
    ));
  }

  private gotoCursor(): void {
    this.redraw();
  }
}
