import { tokenize } from '../term/wrap';
import { charWidth } from '../term/ansi';

type Point = { row: number; col: number };

/** Explicit physical rows avoid xterm's pending-wrap ambiguity at the right edge. */
export function layoutInput(prompt: string, input: string, cursor: number, columns: number) {
  const cols = Math.max(2, columns);
  const rows = [''];
  let col = 0;
  let caret: Point = { row: 0, col: 0 };
  const append = (text: string, width: number) => {
    if (width > 0 && col + width > cols) { rows.push(''); col = 0; }
    rows[rows.length - 1] += text;
    col += width;
  };
  for (const token of tokenize(prompt)) {
    append(token.kind === 'ch' ? token.s : token.seq, token.kind === 'ch' ? token.w : 0);
  }
  let offset = 0;
  for (const ch of input) {
    const width = charWidth(ch.codePointAt(0)!);
    if (width > 0 && col + width > cols) { rows.push(''); col = 0; }
    if (offset === cursor) caret = { row: rows.length - 1, col };
    append(ch, width);
    offset += ch.length;
  }
  // A full final row needs a real next row for the insertion cursor.
  if (col === cols) { rows.push(''); col = 0; }
  if (cursor === input.length) caret = { row: rows.length - 1, col };
  return { rows, caret };
}

/** Tracks only the editor-owned rows; command output above them is untouched. */
export class LineEditorDisplay {
  private row = 0;
  private windowStart = 0;

  reset() { this.row = 0; this.windowStart = 0; }

  render(prompt: string, input: string, cursor: number, cols: number, height: number): string {
    const layout = layoutInput(prompt, input, cursor, cols);
    const available = Math.max(1, height);
    // Keep even very long pasted commands editable without moving into scrollback.
    this.windowStart = Math.min(this.windowStart, Math.max(0, layout.rows.length - available));
    if (layout.caret.row < this.windowStart) this.windowStart = layout.caret.row;
    if (layout.caret.row >= this.windowStart + available) this.windowStart = layout.caret.row - available + 1;
    const visible = layout.rows.slice(this.windowStart, this.windowStart + available);
    const caretRow = layout.caret.row - this.windowStart;
    const endRow = visible.length - 1;
    let output = '\r' + (this.row ? `\x1b[${this.row}A` : '') + '\x1b[0J';
    output += visible.join('\r\n');
    // CR also cancels pending wrap when a clipped window ends on a full row.
    output += '\r';
    if (endRow > caretRow) output += `\x1b[${endRow - caretRow}A`;
    if (layout.caret.col) output += `\x1b[${layout.caret.col}C`;
    this.row = caretRow;
    return output;
  }
}
