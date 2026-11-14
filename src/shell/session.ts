/** Browser-tab tasks, not operating-system processes. Pipeline stages run serially. */
export interface VirtualProcess {
  pid: number;
  ppid: number;
  user: string;
  tty: string;
  state: 'R' | 'S';
  command: string;
  args: string;
  elapsed: number;
}

export interface SessionInfo {
  uptime(): number;
  processes(): VirtualProcess[];
}

export class ShellSession implements SessionInfo {
  private started = performance.now();
  private nextPid = 2;
  private active = new Map<number, { argv: string[]; started: number }>();

  uptime() { return Math.max(0, (performance.now() - this.started) / 1000); }

  begin(argv: string[]): number {
    const pid = this.nextPid++;
    this.active.set(pid, { argv: [...argv], started: performance.now() });
    return pid;
  }

  end(pid: number) { this.active.delete(pid); }

  processes(): VirtualProcess[] {
    const common = { user: 'jyy', tty: 'web/0' };
    return [
      { ...common, pid: 1, ppid: 0, state: 'S', command: 'ghpage-sh', args: 'ghpage-sh', elapsed: this.uptime() },
      ...[...this.active].map(([pid, task]): VirtualProcess => ({
        ...common, pid, ppid: 1, state: 'R',
        command: task.argv[0].split('/').pop() || task.argv[0],
        args: task.argv.join(' '),
        elapsed: Math.max(0, (performance.now() - task.started) / 1000),
      })),
    ];
  }
}

export function elapsedTime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds));
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = Math.floor(total / 86400);
  const hours = Math.floor(total / 3600) % 24;
  const minutes = Math.floor(total / 60) % 60;
  const clock = `${pad(minutes)}:${pad(total % 60)}`;
  return days ? `${days}-${pad(hours)}:${clock}` : hours ? `${pad(hours)}:${clock}` : clock;
}
