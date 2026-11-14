import { Term } from '../term/term';

/** Owns sizing and reveal lifecycle; Term owns xterm, input and TUI sessions. */
export class TerminalView {
  readonly term: Term;
  private observer: ResizeObserver;
  private revealTimer?: ReturnType<typeof setTimeout>;
  private revealed = false;
  private started = false;
  private disposed = false;

  constructor(private host: HTMLElement, screen: HTMLElement, navigate?: (cmd: string) => void) {
    this.term = new Term(screen, navigate);
    // Preserve the original initial fit before the shell writes its first page.
    this.term.fit();
    this.observer = new ResizeObserver(() => this.term.fit());
    this.observer.observe(screen);
  }

  /** Called after shell startup; retain the original font-ready/1.5s fallback. */
  start() {
    if (this.started || this.disposed) return;
    this.started = true;
    const fontReady = document.fonts?.ready;
    this.revealTimer = setTimeout(this.reveal, 1500);
    if (fontReady) void fontReady.then(this.reveal);
    else this.reveal();
  }

  private reveal = () => {
    if (this.revealed || this.disposed) return;
    this.revealed = true;
    clearTimeout(this.revealTimer);
    try {
      this.term.fit();
    } finally {
      this.host.classList.add('ready');
      this.term.focus();
    }
  };

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.revealTimer);
    this.observer.disconnect();
    this.term.dispose();
  }
}
