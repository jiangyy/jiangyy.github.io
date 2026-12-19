// Wiring: build the terminal, registry, store, shell; register /bin commands
// AND one command per content document; wire navigation (history-based, so the
// browser Back button works) and start the REPL.
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/400-italic.css';
import '@fontsource/ibm-plex-mono/700.css';
import '@fontsource/ibm-plex-mono/700-italic.css';
import { TerminalView } from './display/terminal-view';
import { createRegistry } from './shell/registry';
import { Shell } from './shell/shell';
import { createStore } from './content/store';
import { docCommand } from './content/commands';
import { builtinApps } from './apps';

const termHost = document.getElementById('term-host');
const termScreen = document.getElementById('term-screen');
if (!termHost || !termScreen) throw new Error('missing #term-host/#term-screen');

const commandFromHash = () => location.hash.replace(/^#/, '').trim();
const commandFromPath = () => {
  const slug = location.pathname.replace(/^\/+|\/+$/g, '').replace(/\.html$/, '');
  return slug && slug !== 'index' ? slug : '';
};
const initial = commandFromHash() || commandFromPath() || 'index';

let shell: Shell;
// Internal links push a history entry (so Back works) and run the command.
const view = new TerminalView(termHost, termScreen, (cmd) => {
  history.pushState({ cmd }, '', '#' + cmd);
  shell.inject(cmd);
});

const term = view.term;

const registry = createRegistry();
const store = createStore();
for (const cmd of builtinApps) registry.register(cmd);
for (const doc of store.all()) registry.register(docCommand(doc));

shell = new Shell({
  term,
  registry,
  store,
  initialCommand: initial,
  onTitle: (title) => {
    document.title = title;
  },
});

// Back/Forward: run whatever page the history entry recorded.
const onPopState = (e: PopStateEvent) => {
  const cmd = (e.state?.cmd as string | undefined) || commandFromHash() || 'index';
  shell.inject(cmd);
};
window.addEventListener('popstate', onPopState);

// Clear the hash on load so a plain refresh returns to home (index).
history.replaceState({ cmd: initial }, '', location.pathname + location.search);

void shell.start();

view.start();

if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('popstate', onPopState);
  shell.dispose();
  view.dispose();
});
