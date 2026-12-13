#!/usr/bin/env node
// Sets (or removes) ONE variable in the git-ignored .env file without ever
// showing its value.
//
//   pbpaste | npm run env:set -- BILT_CLIENT_SECRET   value from the clipboard
//   npm run env:set -- BILT_CLIENT_SECRET             hidden prompt, then Enter
//   npm run env:set -- BILT_CLIENT_SECRET --unset     remove it
//   node scripts/set-env.mjs NAME --root <dir>        another folder (tests)
//
// Rules this file keeps:
//   - The value is read from stdin or a no-echo prompt only. It is never taken
//     from the command line, never passed to a child process, never printed,
//     and no part of it appears in any message, including error messages.
//   - Command-line arguments are never echoed (one of them could be a secret
//     pasted in the wrong place). A name is printed only after it matched the
//     allowlist.
//   - NAME must be declared in .env.example, so a typo cannot create junk.
//   - .env must be ignored by git, or nothing is written.
//   - The file is written to a 0600 temp file next to .env, then renamed.
//
// Success output is exactly `set NAME (N chars)` or `unset NAME`.
// Exit codes: 0 done; 1 unexpected error; 2 bad usage or name not allowed;
// 3 .env is not ignored by git; 4 value refused; 5 .env cannot be edited
// safely; 130 cancelled.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { allowedNames, errorCode, NAME_RE, parseArgs } from './env-shared.mjs';

const MAX_CHARS = 4096;
const MAX_STDIN_BYTES = 64 * 1024;
const UNSAFE_EDIT =
  '.env has lines this tool cannot edit safely (for example a value that spans several lines); fix that line by hand';

class Refusal extends Error {
  constructor(exitCode, text) {
    super('refused');
    this.exitCode = exitCode;
    this.text = text;
  }
}

const USAGE = [
  'usage: node scripts/set-env.mjs <NAME> [--unset] [--root <dir>]',
  '  The value is read from stdin (for example: pbpaste | npm run env:set -- NAME)',
  '  or, in a terminal, from a prompt that does not show what you type.',
].join('\n');

function restoreTty() {
  try {
    if (process.stdin.isTTY && process.stdin.isRaw) process.stdin.setRawMode(false);
  } catch {
    // nothing useful to do
  }
}
process.on('exit', restoreTty);

function isIgnoredByGit(root) {
  const res = spawnSync('git', ['check-ignore', '-q', '.env'], { cwd: root, stdio: 'ignore' });
  return res.status === 0;
}

async function readPipedValue() {
  const chunks = [];
  let total = 0;
  for await (const chunk of process.stdin) {
    total += chunk.length;
    if (total > MAX_STDIN_BYTES) throw new Refusal(4, `the value is longer than ${MAX_CHARS} characters`);
    chunks.push(chunk);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    throw new Refusal(4, 'the value is not valid UTF-8 text');
  }
}

function promptHidden(name) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    let value = '';
    const finish = (fn, arg) => {
      stdin.off('data', onData);
      restoreTty();
      stdin.pause();
      process.stderr.write('\n');
      fn(arg);
    };
    // Terminal escape sequences (arrow keys, bracketed-paste markers) are
    // skipped, also when one arrives split across chunks.
    let escape = '';
    const onData = (chunk) => {
      for (const ch of String(chunk)) {
        if (escape === 'esc') {
          escape = ch === '[' ? 'csi' : ch === 'O' ? 'ss3' : '';
        } else if (escape === 'csi') {
          if (ch >= '@' && ch <= '~') escape = '';
        } else if (escape === 'ss3') {
          escape = '';
        } else if (ch === '\u001b') {
          escape = 'esc';
        } else if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          return finish(resolve, value);
        } else if (ch === '\u0003') {
          return finish(reject, new Refusal(130, 'cancelled, nothing written'));
        } else if (ch === '\u007f' || ch === '\b') {
          value = Array.from(value).slice(0, -1).join('');
        } else if (ch === '\u0015') {
          value = '';
        } else if (ch >= ' ' && value.length <= MAX_CHARS * 2) {
          value += ch;
        }
      }
      return undefined;
    };
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
    process.stderr.write(`Value for ${name} (typing is hidden; press Enter when done): `);
  });
}

function checkValue(raw) {
  const value = raw.trim();
  if (value.length === 0) throw new Refusal(4, 'the value is empty');
  if (/[\n\r\0]/.test(value)) throw new Refusal(4, 'the value has a line break or a NUL character inside it');
  if (Array.from(value).length > MAX_CHARS) throw new Refusal(4, `the value is longer than ${MAX_CHARS} characters`);
  return value;
}

// Node's parser reads single-quoted and backtick-quoted text literally. Inside
// double quotes it turns the two characters \n into a line break and has no
// escape for a quote, so double quotes come last; the read-back check in
// buildNewText refuses anything that would not come back exactly.
function quote(value) {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('`')) return `\`${value}\``;
  if (!value.includes('"')) return `"${value}"`;
  return null;
}

function sameEntries(a, b) {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  return keysA.length === keysB.length && keysA.every((key, i) => key === keysB[i] && a[key] === b[key]);
}

/** Returns the new file text, or throws a Refusal. `value` is null for --unset. */
function buildNewText(oldText, name, value) {
  const assignsName = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=`);
  const lines = oldText.split('\n');
  const kept = [];
  let newLine = null;
  if (value !== null) {
    const quoted = quote(value);
    if (quoted === null) throw new Refusal(4, 'this value cannot be written to .env in a form that reads back exactly');
    newLine = `${name}=${quoted}`;
  }
  let placed = false;
  let lastOldLine = null;
  for (const line of lines) {
    if (!assignsName.test(line)) {
      kept.push(line);
      continue;
    }
    lastOldLine = line;
    if (newLine !== null && !placed) {
      kept.push(newLine);
      placed = true;
    }
  }
  // A line we drop must hold the whole old value. If the old value continues
  // on the following lines (a hand-written multi-line value), dropping its
  // first line would leave the rest of it behind in the file.
  const before = parseEnv(oldText);
  if (lastOldLine !== null && parseEnv(`${lastOldLine}\n`)[name] !== before[name]) throw new Refusal(5, UNSAFE_EDIT);
  if (newLine !== null && !placed) {
    while (kept.length > 0 && kept[kept.length - 1] === '') kept.pop();
    kept.push(newLine, '');
  }
  let newText = kept.join('\n');
  if (newText !== '' && !newText.endsWith('\n')) newText += '\n';

  // Read-back check: every other variable is unchanged, and NAME is exactly
  // the value (or gone). This also catches hand-written multi-line values.
  if (newLine !== null && parseEnv(`${newLine}\n`)[name] !== value) {
    throw new Refusal(4, 'this value cannot be written to .env in a form that reads back exactly');
  }
  const expected = { ...before };
  if (value === null) delete expected[name];
  else expected[name] = value;
  if (!sameEntries(parseEnv(newText), expected)) throw new Refusal(5, UNSAFE_EDIT);
  return newText;
}

function writeAtomically(envPath, text) {
  const tmp = path.join(path.dirname(envPath), `.env.tmp-${process.pid}-${randomBytes(6).toString('hex')}`);
  let fd;
  let renamed = false;
  try {
    fd = fs.openSync(tmp, 'wx', 0o600);
    fs.fchmodSync(fd, 0o600);
    fs.writeFileSync(fd, text);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, envPath);
    renamed = true;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // already closed
      }
    }
    if (!renamed) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        // never created
      }
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2), ['--unset', '--help']);
  if (args.flags.has('--help')) {
    process.stdout.write(`${USAGE}\n`);
    return;
  }
  if (args.bad || args.positionals.length !== 1) throw new Refusal(2, `expected exactly one variable name\n${USAGE}`);

  const root = args.root;
  const allowed = allowedNames(root);
  if (allowed === null) throw new Refusal(2, 'no readable .env.example in the project folder, so no name is allowed');
  const name = args.positionals[0];
  if (!NAME_RE.test(name) || !allowed.includes(name)) {
    throw new Refusal(2, `that name is not in .env.example. Allowed names:\n  ${allowed.join('\n  ')}`);
  }
  const unset = args.flags.has('--unset');

  if (!isIgnoredByGit(root)) {
    throw new Refusal(3, '.env is not ignored by git in this folder (git check-ignore .env), so nothing was written');
  }

  const envPath = path.join(root, '.env');
  let oldText = '';
  let exists = false;
  try {
    const stat = fs.lstatSync(envPath);
    if (!stat.isFile()) throw new Refusal(5, '.env exists but is not a regular file');
    exists = true;
    oldText = fs.readFileSync(envPath, 'utf8');
  } catch (err) {
    if (err instanceof Refusal) throw err;
    if (errorCode(err) !== 'ENOENT') throw err;
  }

  if (unset) {
    if (exists) writeAtomically(envPath, buildNewText(oldText, name, null));
    process.stdout.write(`unset ${name}\n`);
    return;
  }

  const raw = process.stdin.isTTY ? await promptHidden(name) : await readPipedValue();
  const value = checkValue(raw);
  writeAtomically(envPath, buildNewText(oldText, name, value));
  process.stdout.write(`set ${name} (${Array.from(value).length} chars)\n`);
}

function fail(err) {
  restoreTty();
  if (err instanceof Refusal) {
    process.stderr.write(`env:set: ${err.text}\n`);
    process.exitCode = err.exitCode;
  } else {
    // Never print the error itself: only its short code.
    process.stderr.write(`env:set: unexpected error (${errorCode(err)}); nothing was printed from the value\n`);
    process.exitCode = 1;
  }
}

process.on('uncaughtException', fail);
process.on('unhandledRejection', fail);
main().catch(fail);
