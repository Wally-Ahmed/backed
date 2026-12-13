#!/usr/bin/env node
// Reports which variables are set, by NAME only. Never prints a value or its
// length.
//
//   npm run env:check
//   node scripts/check-env.mjs --root <dir>     another folder (tests)
//
// It reads <root>/.env (if present) into a local object with util.parseEnv; it
// does not load anything into the shell or into process.env. A variable that
// is already set in the real environment wins over .env, the same way the dev
// server loads it (scripts/load-dev-env.ts).
//
// Then it asks the Bilt config module (netlify/functions/_lib/bilt/config.ts)
// whether Bilt would run as the demo stub or as staging, and which variable
// names block staging. If that TypeScript file cannot be imported from plain
// Node, only the set/missing table is printed and the output says so.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { allowedNames, errorCode, parseArgs, SCRIPT_REPO_ROOT } from './env-shared.mjs';

const REASONS = {
  missing: 'missing',
  not_https_url: 'not an https URL',
  production_host: 'a production host, refused',
  not_staging_host: 'not the staging host the Bilt spec names',
};

function isSet(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

async function biltReport(env) {
  let mod;
  try {
    mod = await import(pathToFileURL(path.join(SCRIPT_REPO_ROOT, 'netlify/functions/_lib/bilt/config.ts')).href);
  } catch (err) {
    return [`Bilt mode: not checked (the Bilt config module could not be imported here: ${errorCode(err)})`];
  }
  if (typeof mod.wantsStaging !== 'function' || typeof mod.biltConfigDetails !== 'function') {
    return ['Bilt mode: not checked (the Bilt config module does not export the expected functions)'];
  }
  if (!mod.wantsStaging(env)) return ["Bilt mode: stub (BILT_MODE is not 'staging')"];
  const details = mod.biltConfigDetails(env);
  if (!Array.isArray(details) || details.length === 0) return ['Bilt mode: staging'];
  const lines = ['Bilt mode: stub (BILT_MODE is staging, but these names block it)'];
  for (const item of details) {
    // Names and reasons come from fixed lists in the config module, never from values.
    const name = /^[A-Z][A-Z0-9_]{1,63}$/.test(String(item?.name)) ? item.name : '(unnamed)';
    // A reason this script does not know yet (the module's own fixed code) is shown as is.
    const code = /^[a-z][a-z_]{1,40}$/.test(String(item?.problem)) ? item.problem : 'not usable';
    lines.push(`  ${name}: ${Object.hasOwn(REASONS, code) ? REASONS[code] : code}`);
  }
  return lines;
}

async function main() {
  const args = parseArgs(process.argv.slice(2), ['--help']);
  if (args.flags.has('--help') || args.bad || args.positionals.length > 0) {
    process.stdout.write('usage: node scripts/check-env.mjs [--root <dir>]\n');
    process.exitCode = args.flags.has('--help') ? 0 : 2;
    return;
  }
  const names = allowedNames(args.root);
  if (names === null) {
    process.stderr.write('env:check: no readable .env.example in the project folder\n');
    process.exitCode = 2;
    return;
  }

  let parsed = {};
  let hasFile = false;
  try {
    parsed = parseEnv(fs.readFileSync(path.join(args.root, '.env'), 'utf8'));
    hasFile = true;
  } catch (err) {
    if (errorCode(err) !== 'ENOENT') {
      process.stderr.write(`env:check: .env could not be read (${errorCode(err)})\n`);
      process.exitCode = 1;
      return;
    }
  }

  // What the dev server would see: the real environment wins over .env.
  const env = {};
  const lines = [hasFile ? '.env file: present' : '.env file: none (only the shell environment is checked)'];
  const width = Math.max(...names.map((n) => n.length), 0);
  for (const name of names) {
    const fromShell = name in process.env;
    env[name] = fromShell ? process.env[name] : parsed[name];
    const status = !isSet(env[name]) ? 'missing' : fromShell ? 'set (from the shell environment)' : 'set';
    lines.push(`${name.padEnd(width)}  ${status}`);
  }
  // Other keys are counted, not named: a mangled line could turn part of a
  // value into something that looks like a name.
  const others = Object.keys(parsed).filter((key) => !names.includes(key)).length;
  if (others > 0) lines.push(`${others} other ${others === 1 ? 'entry' : 'entries'} in .env not declared in .env.example (not shown)`);

  lines.push(...(await biltReport(env)));
  process.stdout.write(`${lines.join('\n')}\n`);
}

main().catch((err) => {
  process.stderr.write(`env:check: unexpected error (${errorCode(err)})\n`);
  process.exitCode = 1;
});
