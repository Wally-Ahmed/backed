// Shared by set-env.mjs and check-env.mjs. Plain Node ESM, no dependencies.
// Nothing in here ever handles a variable VALUE.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** A variable name we are willing to write. */
export const NAME_RE = /^[A-Z][A-Z0-9_]{1,63}$/;

/** The repo this script lives in (scripts/ is one level below the root). */
export const SCRIPT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The allowlist: every variable name declared in <root>/.env.example, including
 * commented-out ones such as `# BACKED_STORE=`. Returns null when the file is
 * missing or unreadable.
 */
export function allowedNames(root) {
  let text;
  try {
    text = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  } catch {
    return null;
  }
  const names = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:#\s*)?(?:export\s+)?([A-Z][A-Z0-9_]{1,63})\s*=/.exec(line);
    if (m && !names.includes(m[1])) names.push(m[1]);
  }
  return names;
}

/**
 * Parses argv into { root, flags, positionals, bad }. `bad` is true for an
 * unknown flag or a --root without a folder. Arguments are never echoed by the
 * callers, because a secret pasted in the wrong place could be one of them.
 */
export function parseArgs(argv, knownFlags) {
  const out = { root: SCRIPT_REPO_ROOT, flags: new Set(), positionals: [], bad: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      const next = argv[i + 1];
      if (next === undefined || next === '') out.bad = true;
      else out.root = path.resolve(next);
      i += 1;
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (value === '') out.bad = true;
      else out.root = path.resolve(value);
    } else if (knownFlags.includes(arg)) {
      out.flags.add(arg);
    } else if (arg.startsWith('-')) {
      out.bad = true;
    } else {
      out.positionals.push(arg);
    }
  }
  return out;
}

/** A short, value-free code for an unexpected error (for example EACCES). */
export function errorCode(err) {
  const code = err && typeof err === 'object' ? err.code : undefined;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,60}$/.test(code) ? code : 'UNKNOWN';
}
