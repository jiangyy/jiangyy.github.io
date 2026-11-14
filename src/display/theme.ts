import type { ITerminalOptions } from '@xterm/xterm';

/** Original visual settings, extracted without changing the renderer or palette. */
export const terminalAppearance = {
  fontFamily:
    '"Maple Mono", "Fira Code", "JetBrains Mono", "SFMono-Regular", ui-monospace, Menlo, Consolas, ' +
    '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", ' +
    '"Apple Color Emoji", "Segoe UI Emoji", monospace',
  fontSize: 16,
  lineHeight: 1.0,
  letterSpacing: 0,
  cursorBlink: true,
  theme: {
    background: '#fafafa',
    foreground: '#2e3338',
    cursor: '#4a5158',
    selectionBackground: '#d0d7de',
  },
} satisfies ITerminalOptions;
