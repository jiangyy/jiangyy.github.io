/** Small shell lexer: quotes, escaped characters, empty arguments and pipelines.
 * No expansion, substitution, redirection, or shell expression evaluation. */
function tokenize(line: string, pipes: boolean): string[][] {
  const commands: string[][] = [[]];
  let word = '', started = false, quote = '';
  const flush = () => {
    if (started) commands.at(-1)!.push(word);
    word = ''; started = false;
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && quote !== "'") {
      const next = line[i + 1];
      if (next === undefined) throw new Error('trailing escape');
      if (quote === '"' && !['"', '\\', '$', '`', '\n'].includes(next)) word += c;
      else { i++; if (next !== '\n') word += next; }
      started = true;
    } else if (quote) {
      if (c === quote) quote = '';
      else word += c;
    } else if (c === "'" || c === '"') {
      quote = c; started = true;
    } else if (pipes && c === '|') {
      flush();
      if (!commands.at(-1)!.length) throw new Error('empty pipe segment');
      commands.push([]);
    } else if (/\s/.test(c)) flush();
    else { word += c; started = true; }
  }
  if (quote) throw new Error('unterminated quote');
  flush();
  if (commands.length > 1 && !commands.at(-1)!.length) throw new Error('empty pipe segment');
  return commands;
}
export const parseLine = (line: string): string[] => tokenize(line, false)[0];
export const parsePipeline = (line: string): string[][] => tokenize(line, true);
