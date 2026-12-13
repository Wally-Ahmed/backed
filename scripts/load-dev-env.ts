// Loads <root>/.env into process.env for the local dev server, so the Netlify
// functions served by dev/functions-shim.ts can read the variables. Called from
// vite.config.ts at dev-server start only. Handles names; never logs a value.
//
// Only erasable TypeScript here, so plain Node can import this file too.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

export type DevEnvResult = {
  /** Whether a .env file was found. */
  file: boolean;
  /** Names taken from .env. */
  loaded: string[];
  /** Names in .env that were left alone because the real environment already had them. */
  kept: string[];
  /** Names declared in .env.example (the only ones the log line spells out). */
  known: string[];
};

// Names this process loaded from .env earlier. Vite restarts the dev server in
// the same process when its config changes; without this, a value changed with
// `npm run env:set` would look "already set" and the old one would stay.
const LOADED_KEY = Symbol.for('backed.dev-env.loaded-names');

function declaredNames(root: string): string[] {
  let text: string;
  try {
    text = readFileSync(path.join(root, '.env.example'), 'utf8');
  } catch {
    return [];
  }
  const names: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:#\s*)?(?:export\s+)?([A-Z][A-Z0-9_]{1,63})\s*=/.exec(line);
    if (m && !names.includes(m[1])) names.push(m[1]);
  }
  return names;
}

export function loadDevEnv(root: string): DevEnvResult {
  const store = globalThis as unknown as Record<symbol, string[] | undefined>;
  for (const name of store[LOADED_KEY] ?? []) delete process.env[name];
  store[LOADED_KEY] = [];

  const known = declaredNames(root);
  const file = path.join(root, '.env');
  if (!existsSync(file)) return { file: false, loaded: [], kept: [], known };

  const names = Object.keys(parseEnv(readFileSync(file, 'utf8')));
  const loaded = names.filter((name) => !(name in process.env));
  const kept = names.filter((name) => name in process.env);
  // Node's loader: never overrides a variable the real environment already has.
  process.loadEnvFile(file);
  store[LOADED_KEY] = loaded;
  return { file: true, loaded, kept, known };
}

// Names declared in .env.example are spelled out; anything else is counted,
// because a mangled .env line could turn part of a value into a "name".
function describe(names: string[], known: string[]): string {
  const shown = names.filter((name) => known.includes(name));
  const hidden = names.length - shown.length;
  const parts = [...shown];
  if (hidden > 0) parts.push(`${hidden} not in .env.example`);
  return parts.length > 0 ? parts.join(', ') : 'none';
}

/** One line for the dev-server log: names only. */
export function devEnvLogLine(result: DevEnvResult): string {
  if (!result.file) return '[backed] no .env file: Bilt runs as the demo stub unless the shell sets the variables';
  const kept = result.kept.length > 0 ? `; already set in the shell, left alone: ${describe(result.kept, result.known)}` : '';
  return `[backed] loaded from .env (names only): ${describe(result.loaded, result.known)}${kept}`;
}
