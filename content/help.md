# Help

This site is a terminal. Run `index`, `bio`, or `papers` to open a formatted
page. Tools live in `/bin`; text tools read the stored Markdown as plain text.

## commands

- `ls [-laAhSrRFpd1] [path...]` list files and directories
- `echo [-nEe] [text...]` print text (`-n` omits newline; `-e` enables escapes)
- `cat [-etuv] [file...]` concatenate files or stdin; show line ends/tabs/controls
- `head [-n N | -c N | -N] [-qv] [file...]` first lines or UTF-8 bytes
- `tail [-n N | -c N | -N] [-qv] [file...]` last lines or bytes; `+N` starts at position N
- `wc [-lwmcL] [file...]` count newlines, words, characters, bytes, or longest line
- `grep [-FivnxclLqHh] [-e text]... [-m N] [text] [file...]` search literal text
- `find [path...] [-name glob] [-type f|d] [-mindepth N] [-maxdepth N]` walk directories
- `sort [-nrufbsCc] [-k N[,M]] [-t char] [file...]` sort lines, numerically or by fields
- `uniq [-cdui] [-f N] [-s N] [-w N] [file]` group adjacent equal lines
- `cut (-b list | -c list | -f list) [-d char] [-s] [file...]` extract bytes, characters or fields
- `tr [-cds] set1 [set2]` translate, delete or squeeze stdin characters
- `printf format [args...]` formatted output, without an automatic newline
- `basename [-a] [-s suffix] path`, `dirname path...` split path names
- `realpath [-em] path...` normalize absolute virtual paths
- `stat [-c format] path...` inspect virtual file metadata
- `du [-abchks] [-d N] [path...]` total stored content size
- `history [N]` list recent commands (`-c` clears, `-d N` deletes an entry)
- `tree [path]` draw the filesystem as a tree
- `more [path]`, `less [path]` page formatted content or stdin (space/b/q)
- `cd [dir]`, `pwd` change or show the working directory
- `ps [-ef] [-p PID] [-o fields]` list this tab's virtual shell processes
- `neofetch [--off] [--stdout]` show site/session information and an ASCII logo
- `clear` clear the screen
- `exit` return to the home page (also Ctrl-D on an empty line)

## examples

- `ls -l` shows permissions and sizes; `ls -lhS` uses readable sizes, largest first.
- `ls -aR` includes hidden entries and visits subdirectories.
- `echo -e 'one\ntwo' | wc -l` prints and counts two lines.
- `cat bio | head -n 5` prints the first five lines of Markdown.
- `tail -n +3 papers` starts at the third line.
- `wc -lwmc bio papers` counts each file and prints a total.
- `grep -in 'software' bio` searches without case sensitivity and shows line numbers.
- `grep -v -e 'AI' -e 'software' bio` excludes lines containing either phrase.
- `grep -c '2026' papers` counts matching lines.
- `find . -iname '*paper*' -type f` searches names without case sensitivity.
- `find . -maxdepth 1 -type d` lists directories at most one level down.

- `printf '%s\n' banana apple banana | sort | uniq -c` counts sorted duplicates.
- `printf 'name:score\njyy:42\n' | cut -d: -f1` extracts the first field.
- `echo hello | tr '[:lower:]' '[:upper:]'` converts text to uppercase.
- `stat -c '%n %s bytes' team`, `du -bh` inspect content sizes.
- `history 10`, `!!`, `!3` list and rerun previous commands.

## details

`ls -l` uses read-only virtual permissions and UTF-8 document sizes. Unavailable
metadata (link counts, owners, groups, dates, and directory/executable sizes)
is shown as `-`. `-a` includes `.` and `..`; `-A` omits those two entries.

Text tools read stdin when no files are given. Use `-` as a file operand for
stdin, and `--` before filenames or search text that begin with `-`.
`head`/`tail -q` hide file headers; `-v` always shows them. `tail -n 0` prints nothing.

`grep` is literal-only (`-F` is optional): `-i` ignores case, `-v` inverts,
`-x` matches a whole line, `-n` adds line numbers, `-c` counts matches, `-l`/`-L`
list files with/without matches, and `-q` suppresses output. `-H`/`-h` control
filename prefixes. Regex options are not supported.

`find` also accepts `-iname`, `-path`, `-ipath`, `-empty`, `-print`, and `-print0`.
Patterns support `*` and `?`; multiple filters are combined with AND.
Unsupported options produce an error rather than being silently ignored.
Use `--help` on `ls`, `cat`, `head`, `tail`, `wc`, `grep`, `find`, `echo`, `ps`, `neofetch`, or `cd` for usage.

`ps` tracks the virtual shell and currently executing commands, not OS processes.
Try `ps -ef`, `ps -p 1`, or `ps -o pid,ppid,stat,etime,args`. `-A`/`-e` show
all tasks, `-P` selects parent PIDs, and `-o HELP` lists fields. CPU time is
unavailable and shown as `-`; `etime` is elapsed wall time. Pipeline stages run
one at a time, so completed stages no longer appear.

`neofetch` shows seven lines of site/session information, matching the ASCII
logo height: environment, uptime, shell, terminal dimensions, and content counts. `--off` hides the logo; `--stdout` removes decoration for plain text.
It does not inspect real system processes or hardware.

`sort -k` supports field numbers/ranges (`N` or `N,M`), not character offsets
or per-key flags. `-n` compares ordinary decimals; `-c`/`-C` check sorted input.
`uniq` only combines adjacent duplicates, so use `sort` first for global counts.
`cut` accepts comma-separated positions and ranges (`1,3-5,8-`).
`tr` supports simple ranges, common ASCII classes, and escaped characters.

`printf` supports `%s`, `%c`, `%b`, integers (`%d`, `%i`, `%u`, `%o`, `%x`),
floats (`%f`, `%e`, `%g`), width/precision, `%%`, and backslash escapes. Its
format repeats for extra arguments. Integer inputs must fit JS's safe range;
width is capped at 10,000 and precision at 100.

`du` measures stored document payloads, not disk allocation. Directory overhead
and unavailable executable bytes contribute zero. `stat` reports unavailable
inode/owner/timestamp fields as `-`. `realpath` allows a missing final component
by default; `-e` requires existence and `-m` allows missing components.
`history -s command...` saves a command without running it. History is tab-local;
`!!` and `!N` work as standalone commands, not embedded expansions.
All new tools accept `--help` for their supported options.

## tips

- Errors are shown separately and do not become input to the next pipe stage.
- Single/double quotes and backslash escapes work; quote patterns containing `|`.
- Paths: `./papers`, `/help`, `../`; nested document directories work with `cd`.
- History: ↑/↓ or Ctrl-P/N. Cancel: Ctrl-C. Clear: Ctrl-L.
