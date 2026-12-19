// Terminal abstraction over xterm.js. Owns the xterm instance + addons and exposes
// two modes:
//   - shell mode: raw input via onShellData (the shell implements line editing)
//   - tui mode:   takeOver() hands an app exclusive key + draw control
//
// Uses xterm's default DOM renderer (no canvas/webgl addon): on resize it updates
// the DOM row-by-row instead of clearing a whole canvas, so window-dragging
// doesn't flicker. OSC 8 hyperlinks still work.
import { Terminal } from '@xterm/xterm';
import { terminalAppearance } from '../display/theme';
import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import '@xterm/xterm/css/xterm.css';
import type { KeyEvent, TermSize, TerminalPort, TuiSession } from './types';

export type { KeyEvent, TermSize, TerminalPort, TuiSession };

/** If `target` is an internal same-page link, return its command slug; else null. */
function internalPage(target: string): string | null {
  if (target.startsWith('#')) return target.slice(1) || null;
  try {
    const u = new URL(target, location.href);
    if (u.origin === location.origin && u.pathname === location.pathname && u.hash) {
      return u.hash.slice(1) || null;
    }
  } catch {
    /* not a url */
  }
  return null;
}

export class Term implements TerminalPort {
  readonly xterm: Terminal;
  private fitAddon = new FitAddon();
  private mode: 'shell' | 'tui' = 'shell';
  private shellDataCb?: (d: string) => void;
  private shellResizeCb?: (size: TermSize) => void;
  private tuiKeyCb?: (e: KeyEvent) => void;
  private tuiResizeCb?: (size: TermSize) => void;
  private cleanups: Array<() => void> = [];
  private readonly onNavigate?: (cmd: string) => void;

  constructor(host: HTMLElement, onNavigate?: (cmd: string) => void) {
    this.onNavigate = onNavigate;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.xterm = new Terminal({
      ...terminalAppearance,
      cursorBlink: prefersReducedMotion ? false : terminalAppearance.cursorBlink,
      allowProposedApi: true,
      linkHandler: {
        allowNonHttpProtocols: true,
        activate: (_event, target) => {
          // Internal same-page links go through onNavigate (pushState + run);
          // everything else opens in a new tab.
          const page = internalPage(target);
          if (page !== null) {
            this.onNavigate?.(page);
            return;
          }
          window.open(target, '_blank', 'noopener');
        },
      },

    });

    this.xterm.loadAddon(this.fitAddon);
    this.xterm.open(host);
    this.hardenInputHelper();

    try {
      // Wide-character (CJK / emoji) width handling.
      this.xterm.loadAddon(new Unicode11Addon());
      this.xterm.unicode.activeVersion = '11';
    } catch (e) {
      console.warn('unicode11 addon unavailable', e);
    }

    const d1 = this.xterm.onData((d) => {
      if (this.mode === 'shell') this.shellDataCb?.(d);
    });
    this.cleanups.push(() => d1.dispose());

    const d2 = this.xterm.onKey((e) => {
      if (this.mode === 'tui') this.tuiKeyCb?.(e);
    });
    this.cleanups.push(() => d2.dispose());

    const d3 = this.xterm.onResize(({ cols, rows }) => {
      if (this.mode === 'tui') this.tuiResizeCb?.({ cols, rows });
      else this.shellResizeCb?.({ cols, rows });
    });
    this.cleanups.push(() => d3.dispose());
  }

  /** Suppress browser/IME/extension overlays on xterm's hidden helper textarea. */
  private hardenInputHelper() {
    const ta = this.xterm.textarea;
    if (!ta) return;
    ta.setAttribute('autocomplete', 'off');
    ta.setAttribute('autocorrect', 'off');
    ta.setAttribute('autocapitalize', 'off');
    ta.setAttribute('spellcheck', 'false');
    ta.setAttribute('data-gramm', 'false');
    ta.setAttribute('data-gramm_editor', 'false');
    ta.setAttribute('data-enable-grammarly', 'false');
    ta.setAttribute('data-1p-ignore', 'true');
    ta.setAttribute('data-lpignore', 'true');
  }

  get cols() {
    return this.xterm.cols;
  }
  get rows() {
    return this.xterm.rows;
  }

  write(s: string) {
    this.xterm.write(s.replace(/(?<!\r)\n/g, '\r\n'));
  }
  print(s: string) {
    this.write(s + '\n');
  }
  clear() {
    this.xterm.clear();
  }
  fit() {
    // Fit xterm to its host; the host's column count is capped in CSS
    // (max-width: calc(80ch + ...) in index.html), so this is all that's needed.
    this.fitAddon.fit();
  }
  focus() {
    this.xterm.focus();
  }

  /** Shell-mode raw keystream. Returns an unsubscribe. */
  onShellData(cb: (d: string) => void): () => void {
    this.shellDataCb = cb;
    return () => {
      if (this.shellDataCb === cb) this.shellDataCb = undefined;
    };
  }

  /** Shell-mode resize notifications. Returns an unsubscribe. */
  onShellResize(cb: (size: TermSize) => void): () => void {
    this.shellResizeCb = cb;
    return () => {
      if (this.shellResizeCb === cb) this.shellResizeCb = undefined;
    };
  }

  /** Hand the terminal to a TUI app. */
  takeOver(): TuiSession {
    this.mode = 'tui';
    const xt = this.xterm;
    const self = this;
    return {
      get cols() {
        return xt.cols;
      },
      get rows() {
        return xt.rows;
      },
      write: (s) => xt.write(s),
      clear: () => xt.reset(),
      onKey: (cb) => {
        self.tuiKeyCb = cb;
        return () => {
          if (self.tuiKeyCb === cb) self.tuiKeyCb = undefined;
        };
      },
      onResize: (cb) => {
        self.tuiResizeCb = cb;
        return () => {
          if (self.tuiResizeCb === cb) self.tuiResizeCb = undefined;
        };
      },
      release: () => {
        self.mode = 'shell';
      },
    };
  }

  dispose() {
    for (const c of this.cleanups) c();
    this.xterm.dispose();
  }
}
