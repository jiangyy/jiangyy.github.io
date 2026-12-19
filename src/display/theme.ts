import type { ITerminalOptions } from '@xterm/xterm';

/** Ghostty-inspired default terminal palette and font settings. */
export const terminalAppearance = {
  fontFamily:
    '"IBM Plex Mono", "Maple Mono", "Fira Code", "JetBrains Mono", "SFMono-Regular", ui-monospace, Menlo, Consolas, ' +
    '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", ' +
    '"Apple Color Emoji", "Segoe UI Emoji", monospace',
  fontSize: 16,
  lineHeight: 1.0,
  letterSpacing: 0,
  cursorBlink: true,
  theme: {
    background: '#282c34',
    foreground: '#eef0f4',
    cursor: '#ffffff',
    cursorAccent: '#282c34',
    selectionBackground: '#3e4451',
    black: '#1d1f21',
    red: '#cc6666',
    green: '#b5bd68',
    yellow: '#f0c674',
    blue: '#81a2be',
    magenta: '#b294bb',
    cyan: '#8abeb7',
    white: '#c5c8c6',
    brightBlack: '#666666',
    brightRed: '#d54e53',
    brightGreen: '#b9ca4a',
    brightYellow: '#e7c547',
    brightBlue: '#7aa6da',
    brightMagenta: '#c397d8',
    brightCyan: '#70c0b1',
    brightWhite: '#eaeaea',
  },
} satisfies ITerminalOptions;
