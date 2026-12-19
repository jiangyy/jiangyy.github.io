# ghpage — terminal-style homepage

A single-page, fully static personal site that pretends to be a terminal.
Built on `xterm.js` with a tiny shell on top. Content is plain markdown; the
compiler turns it into structured data the runtime consumes. Deployed to
GitHub Pages (`jiangyy.github.io`).

## Architecture — four decoupled layers

```
content/*.md ──[compiler]──▶ src/generated/content.ts (manifest)
                                   │
index.html ──vite──▶ dist/         ▼
                     runtime:   main.ts
                        ├─ display/  terminal appearance + sizing/reveal lifecycle
                        ├─ term/     xterm.js wrapper + ANSI/TUI primitives + buttons
                        ├─ shell/    Registry + Parser + REPL (pipes, history, inject)
                        ├─ content/  manifest store + markdown→ANSI renderer + doc commands
                        └─ apps/     oneshot & TUI commands, plugin-registered
```

- **content** — pure markdown. No frontmatter, no type markers. The directory
  tree *is* the structure (`about.md` → `about`, `blog/hello.md` → `blog/hello`).
  The compiler alone decides what each document becomes (today: everything is a
  page; the `analyze()` hook is where a future LLM-driven pass decides kind and
  generated artifacts).
- **compiler** (`scripts/build-content.ts`) — standalone, runnable on its own.
  Emits `src/generated/content.ts`. Re-runs automatically in dev via the vite
  plugin whenever `content/` changes.
- **framework** (`term/`, `shell/`) — knows nothing about markdown. `shell/types.ts`
  is the contract every command codes against.
- **apps** (`apps/`) — each file exports a `Command`; add one and register it in
  `apps/index.ts`. Nothing else changes.

## Commands: oneshot and TUI share one shell

A `Command` is just `run(ctx, argv)`. Oneshot commands read `ctx.stdin` / write
`ctx.stdout`. A TUI command calls `ctx.term.takeOver()`, draws and handles keys,
then `release()`s — the shell awaits `run`, so the two never fight over input.
Pipes work (`cat bio | wc -l`) because the shell chains `stdout` → next `stdin`.

Every content document is also a command: `bio` opens the formatted page,
while `cat bio` reads its stored Markdown. `cat`, `head`, `tail`, `wc`, and
`grep` use the same raw text reader, independent of terminal width. Diagnostics
use `ctx.stderr` and bypass pipes. Commands can return an exit status; the shell
retains the final pipeline status as `lastExitStatus`.

## Scripts

| script            | what it does                                       |
| ----------------- | -------------------------------------------------- |
| `npm run dev`     | vite dev server; recompiles content on save        |
| `npm run build`   | compile content + production bundle to `dist/`     |
| `npm run preview` | serve the built `dist/` locally                    |
| `npm test`        | node:test unit tests (parser/render/store/...)      |
| `npm run typecheck` | `tsc --noEmit`                                   |
| `npm run deploy`  | build + push `dist/` to the `gh-pages` branch      |

## Try it

`help`, `ls -lh`, `bio`, `cat bio | wc -l`, `grep -in software bio`, `tree`, `more help`. Or
click the buttons on top — they just inject a command.

## Display ownership

`display/theme.ts` holds the xterm font and Ghostty-inspired palette settings.
`TerminalView` owns initial fitting, resize observation, font-ready reveal and
cleanup. `Term` owns the xterm DOM renderer, addons, input and TUI sessions;
`main.ts` wires navigation, shell startup and disposal.

Styling lives in `public/style.css` and `index.html`, with `.xterm-rows`
non-interactive so mobile touch gestures land on the stable `.xterm-screen`
surface. The build also emits plain-text Markdown mirrors (`/<slug>.md`),
`/llms.txt`, `/llms-full.txt`, `/robots.txt`, and `/sitemap.xml` for `curl`
readers and automated content discovery.

## Command compatibility

The small text/FS tools follow the common options of
[Toybox](https://github.com/landley/toybox/tree/master/toys/posix); see `help`
for the implemented subset. Shared option parsing supports short-option groups,
attached values, `--`, and strict errors. Text commands support multiple files
and `-` for stdin; line slicing preserves final unterminated lines. `wc` counts
UTF-8 bytes separately from Unicode characters and expands tabs for `-L`.

Deliberate limits: `grep` only performs literal matching, `find` supports AND
filters and `*`/`?` globs, and the filesystem is read-only. `ls -l` reports
virtual capabilities and known document byte sizes; unavailable metadata uses
`-`, with no invented timestamps or disk usage. There are no symlinks,
`tail -f`, regex engines, find actions, shell expansion or redirection.
`cat -u` is accepted but buffering is irrelevant for in-memory input.

Pipes carry JavaScript strings, not binary streams. Byte slices that cut a
UTF-8 character display the replacement character, and repeated `-` operands
consume stdin once rather than retaining a seekable stream position. Output
column spacing and some Unicode/locale edge cases differ from native Toybox.
The pager remains presentation-oriented; executing page commands also retains
formatted output. Neither path changes the terminal's visual theme.

`ps` uses the shell-owned `ShellSession` task registry: PID 1 is the virtual
shell; each command gets a monotonically increasing PID and is removed in a
`finally` block. `-A`/`-e`, `-f`, `-p`, `-P`, and selected `-o` fields are
supported. CPU accounting is unavailable (`TIME` is `-`). These are tasks in
this tab, not browser or OS processes; pipelines are sequential.

`neofetch` reports site/session information with a responsive ASCII logo.
Piped output and `--stdout` are plain text; `--off` hides the logo. No external
requests, hardware probing, dependencies or rendering changes are involved.

The text tool set also includes `sort`, `uniq`, `cut`, `tr`, and `printf`.
Path/metadata tools include `basename`, `dirname`, `realpath`, `stat`, and `du`.
See `help` for option subsets and deliberate differences: Unicode text streams,
ASCII character classes, simple sort field keys, and content-size (not disk)
accounting. History supports listing/editing and standalone `!!`/`!N` replay.

`LineEditorDisplay` lays out physical input rows and redraws the owned region,
including cross-row editing and clearing shortened input. Very long commands
use a cursor-following viewport rather than repeatedly spilling into scrollback.
The dev-only xterm headless engine tests actual terminal screen/cursor behavior;
it is not bundled into the website. Unterminated command output is separated
from the next prompt without altering piped data.
