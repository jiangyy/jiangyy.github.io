// Pure terminal contracts with no xterm.js runtime or CSS imports.
// Shell, apps, and tests depend on these interfaces rather than on `Term`.

export interface KeyEvent {
  key: string;
  domEvent: KeyboardEvent;
}

export interface TermSize {
  cols: number;
  rows: number;
}

/** Control surface handed to a TUI app while it owns the terminal. */
export interface TuiSession {
  readonly cols: number;
  readonly rows: number;
  write(s: string): void;
  clear(): void;
  onKey(cb: (e: KeyEvent) => void): () => void;
  onResize(cb: (size: TermSize) => void): () => void;
  /** Return control to the shell. */
  release(): void;
}

/** Minimal terminal port consumed by the shell and commands. */
export interface TerminalPort {
  readonly cols: number;
  readonly rows: number;
  write(s: string): void;
  print(s: string): void;
  clear(): void;
  onShellData(cb: (d: string) => void): () => void;
  onShellResize?(cb: (size: TermSize) => void): () => void;
  takeOver(): TuiSession;
}
