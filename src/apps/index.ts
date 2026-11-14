import type { Command } from '../shell/types';
import { ls } from './ls';
import { cat } from './cat';
import { echo } from './echo';
import { head } from './head';
import { tail } from './tail';
import { grep } from './grep';
import { find } from './find';
import { tree } from './tree';
import { more, less } from './more';
import { cd } from './cd';
import { pwd } from './pwd';
import { wc } from './wc';
import { clear } from './clear';
import { exit } from './exit';
import { whoami } from './whoami';
import { ps } from './ps';
import { neofetch } from './neofetch';
import { sort } from './sort';
import { uniq } from './uniq';
import { cut } from './cut';
import { tr } from './tr';
import { printf } from './printf';
import { stat } from './stat';
import { du } from './du';
import { history } from './history';
import { basename, dirname, realpath } from './paths';

/** Built-in /bin command set. Register more apps here — that's the only wiring. */
export const builtinApps: Command[] = [
  ls, cat, echo, head, tail, grep, find, tree, more, less, cd, pwd, wc, clear, exit, whoami, ps, neofetch,
  sort, uniq, cut, tr, printf, basename, dirname, realpath, stat, du, history,
];
