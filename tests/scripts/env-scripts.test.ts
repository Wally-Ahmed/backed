// Runs scripts/set-env.mjs and scripts/check-env.mjs as child processes against
// a throwaway git repo in the system temp folder. Every value is a random fake
// made here. No test ever touches this repo's own .env: each run passes --root.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Each test starts several Node processes; allow for a busy machine.
vi.setConfig({ testTimeout: 60_000 });

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SET_ENV = path.join(REPO, 'scripts', 'set-env.mjs');
const CHECK_ENV = path.join(REPO, 'scripts', 'check-env.mjs');
const LOADER = path.join(REPO, 'scripts', 'load-dev-env.ts');

const EXAMPLE = [
  '# names only',
  'BILT_MODE=',
  'BILT_TOKEN_URL=',
  'BILT_API_BASE_URL=',
  'BILT_CHECKOUT_HOST=',
  'BILT_CLIENT_ID=',
  'BILT_CLIENT_SECRET=',
  '# optional, commented out:',
  '# BACKED_STORE=',
  '',
].join('\n');

type Run = { status: number | null; stdout: string; stderr: string };

let root = '';

/** A clean environment: no BILT_* from the developer's shell, no global git config. */
function cleanEnv(extra: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env.PATH ?? '',
    HOME: root,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    ...extra,
  };
}

function run(script: string, args: string[], input = '', extraEnv: Record<string, string> = {}): Run {
  const res = spawnSync(process.execPath, [script, ...args, '--root', root], {
    input,
    encoding: 'utf8',
    env: cleanEnv(extraEnv),
    timeout: 20_000,
  });
  return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
}

const setEnv = (name: string, value: string, extra: string[] = []) => run(SET_ENV, [name, ...extra], value);
const fake = (prefix = 'fake') => `${prefix}_${randomBytes(18).toString('hex')}`;
const envPath = () => path.join(root, '.env');
const readEnv = () => parseEnv(fs.readFileSync(envPath(), 'utf8')) as Record<string, string>;
const leftovers = () => fs.readdirSync(root).filter((f) => f.startsWith('.env') && f !== '.env' && f !== '.env.example');

/** The value, and any 8-character piece of it, must be absent from all output. */
function expectNoLeak(result: Run, value: string): void {
  const out = result.stdout + result.stderr;
  expect(out.includes(value)).toBe(false);
  const pieces = value.split(/\s+/).filter((p) => p.length >= 8);
  for (const piece of pieces) {
    expect(out.includes(piece.slice(0, 8))).toBe(false);
    expect(out.includes(piece.slice(-8))).toBe(false);
  }
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backed-env-test-'));
  fs.writeFileSync(path.join(root, '.env.example'), EXAMPLE);
  fs.writeFileSync(path.join(root, '.gitignore'), '.env\n.env.*\n!.env.example\n');
  const init = spawnSync('git', ['init', '-q'], { cwd: root, env: cleanEnv(), encoding: 'utf8' });
  expect(init.status).toBe(0);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('set-env', () => {
  it('sets a new name and prints only the name and length', () => {
    const value = fake();
    const res = setEnv('BILT_CLIENT_SECRET', `${value}\n`);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe(`set BILT_CLIENT_SECRET (${value.length} chars)\n`);
    expect(res.stderr).toBe('');
    expect(readEnv()).toEqual({ BILT_CLIENT_SECRET: value });
    expectNoLeak(res, value);
    expect(leftovers()).toEqual([]);
  });

  it('strips surrounding whitespace and the trailing newline', () => {
    const value = fake();
    const res = setEnv('BILT_CLIENT_ID', `  \t${value} \r\n\n`);
    expect(res.status).toBe(0);
    expect(readEnv().BILT_CLIENT_ID).toBe(value);
  });

  it('replaces an existing name and keeps the other lines', () => {
    const old = fake('old');
    const keep = fake('keep');
    fs.writeFileSync(
      envPath(),
      `# my notes\nBILT_CLIENT_ID=${keep}\n\nexport BILT_CLIENT_SECRET="${old}"\nBILT_MODE=staging\nBILT_CLIENT_SECRET=${old}\n`,
    );
    const value = fake('new');
    const res = setEnv('BILT_CLIENT_SECRET', value);
    expect(res.status).toBe(0);
    const text = fs.readFileSync(envPath(), 'utf8');
    expect(text).toContain('# my notes\n');
    expect(text).toContain(`BILT_CLIENT_ID=${keep}\n`);
    expect(text).toContain('BILT_MODE=staging\n');
    expect(text.includes(old)).toBe(false);
    expect(text.match(/BILT_CLIENT_SECRET/g)).toHaveLength(1);
    expect(readEnv()).toEqual({ BILT_CLIENT_ID: keep, BILT_MODE: 'staging', BILT_CLIENT_SECRET: value });
    expectNoLeak(res, value);
    expectNoLeak(res, old);
    expectNoLeak(res, keep);
  });

  it('--unset removes the name, keeps the rest, and does not wait for input', () => {
    const value = fake();
    const keep = fake('keep');
    fs.writeFileSync(envPath(), `BILT_CLIENT_ID=${keep}\nBILT_CLIENT_SECRET='${value}'\n`);
    const res = setEnv('BILT_CLIENT_SECRET', '', ['--unset']);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('unset BILT_CLIENT_SECRET\n');
    expect(readEnv()).toEqual({ BILT_CLIENT_ID: keep });
    expectNoLeak(res, value);
    // With no .env at all it still succeeds and creates nothing.
    fs.rmSync(envPath());
    expect(setEnv('BILT_CLIENT_SECRET', '', ['--unset']).status).toBe(0);
    expect(fs.existsSync(envPath())).toBe(false);
  });

  it('accepts a name that .env.example only lists commented out', () => {
    const res = setEnv('BACKED_STORE', 'memory');
    expect(res.status).toBe(0);
    expect(readEnv()).toEqual({ BACKED_STORE: 'memory' });
  });

  it('refuses an unknown name with exit 2 and lists the allowed names', () => {
    const value = fake();
    for (const name of ['BILT_CLIENT_SECRTE', 'bilt_mode', 'PATH', 'X']) {
      const res = setEnv(name, value);
      expect(res.status).toBe(2);
      expect(res.stdout).toBe('');
      expect(res.stderr).toContain('BILT_CLIENT_SECRET');
      expect(res.stderr).toContain('BACKED_STORE');
      expectNoLeak(res, value);
    }
    expect(fs.existsSync(envPath())).toBe(false);
  });

  it('never echoes its arguments, in case a secret is pasted where the name goes', () => {
    const value = fake();
    for (const args of [[value], ['BILT_MODE', value], [`--${value}`, 'BILT_MODE'], [value.toUpperCase()]]) {
      const res = run(SET_ENV, args, 'x');
      expect(res.status).toBe(2);
      expectNoLeak(res, value);
      expectNoLeak(res, value.toUpperCase());
    }
    expect(fs.existsSync(envPath())).toBe(false);
  });

  it('refuses an empty value, a line break or NUL inside, and an over-long value (exit 4)', () => {
    const first = fake('line1');
    const second = fake('line2');
    const long = fake('long').repeat(120); // > 4096 chars
    const huge = fake('huge').repeat(3000); // > 64 KB
    const cases = ['', '  \n\t\n', `${first}\n${second}`, `${first}\r${second}`, `${first}\0${second}`, long, huge];
    for (const value of cases) {
      const res = setEnv('BILT_CLIENT_SECRET', value);
      expect(res.status).toBe(4);
      expect(res.stdout).toBe('');
      expectNoLeak(res, first);
      expectNoLeak(res, second);
      expectNoLeak(res, long.slice(0, 40));
      expectNoLeak(res, huge.slice(0, 40));
    }
    expect(fs.existsSync(envPath())).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('round-trips awkward values exactly through util.parseEnv', () => {
    const id = fake('awk');
    const values = [
      `${id} with spaces # and a hash`,
      `${id}=a=b==`,
      `${id}"double"`,
      `${id}'single'`,
      `${id}\`backtick\``,
      `${id} $HOME \${NOT_EXPANDED} $(nope)`,
      `${id}\\back\\slash\\`,
      `${id}\\n literal backslash-n and 'single'`,
      `${id}\\n "double" and \`backtick\``,
      `${id} 'single' and "double" \\n`,
      `${id} 'single' and \`backtick\``,
      `#${id}`,
      `"${id}"`,
      `'${id}'`,
      `${id} café \u{1F600}  x`,
      `${id}\ttab`,
    ];
    for (const value of values) {
      const res = setEnv('BILT_CLIENT_SECRET', value);
      expect(res.status, JSON.stringify(res.stderr)).toBe(0);
      expect(res.stdout).toBe(`set BILT_CLIENT_SECRET (${Array.from(value).length} chars)\n`);
      expect(readEnv().BILT_CLIENT_SECRET).toBe(value);
      expectNoLeak(res, value);
    }
  });

  it('refuses, without leaking, a value it cannot store exactly', () => {
    const id = fake('quotes');
    fs.writeFileSync(envPath(), 'BILT_MODE=staging\n');
    const before = fs.readFileSync(envPath(), 'utf8');
    // All three quote characters; and a value only double quotes could hold but
    // that Node would change (\n becomes a line break inside double quotes).
    for (const value of [`${id} ' " \` end`, `${id} ' \` \\n end`]) {
      const res = setEnv('BILT_CLIENT_SECRET', value);
      expect(res.status).toBe(4);
      expect(res.stdout).toBe('');
      expectNoLeak(res, value);
    }
    expect(fs.readFileSync(envPath(), 'utf8')).toBe(before);
    expect(leftovers()).toEqual([]);
  });

  it('refuses to edit around a hand-written multi-line value (exit 5) and leaves the file alone', () => {
    const multi = fake('multi');
    const text = `BILT_CLIENT_SECRET="${multi}\nsecond line"\nBILT_MODE=staging\n`;
    fs.writeFileSync(envPath(), text);
    const value = fake();
    const res = setEnv('BILT_CLIENT_SECRET', value);
    expect(res.status).toBe(5);
    expect(fs.readFileSync(envPath(), 'utf8')).toBe(text);
    expectNoLeak(res, value);
    expectNoLeak(res, multi);
    expect(leftovers()).toEqual([]);
  });

  it('writes .env with mode 0600, also when it replaces a looser file', () => {
    expect(setEnv('BILT_CLIENT_ID', fake()).status).toBe(0);
    expect(fs.statSync(envPath()).mode & 0o777).toBe(0o600);
    fs.chmodSync(envPath(), 0o644);
    expect(setEnv('BILT_CLIENT_SECRET', fake()).status).toBe(0);
    expect(fs.statSync(envPath()).mode & 0o777).toBe(0o600);
    expect(leftovers()).toEqual([]);
  });

  it('refuses with exit 3 when .env is not ignored by git', () => {
    const value = fake();
    fs.writeFileSync(path.join(root, '.gitignore'), 'node_modules/\n');
    const res = setEnv('BILT_CLIENT_SECRET', value);
    expect(res.status).toBe(3);
    expect(res.stdout).toBe('');
    expect(fs.existsSync(envPath())).toBe(false);
    expect(leftovers()).toEqual([]);
    expectNoLeak(res, value);
    // --unset is a write too.
    expect(setEnv('BILT_CLIENT_SECRET', '', ['--unset']).status).toBe(3);
  });

  it('refuses with exit 3 when the folder is not a git repo at all', () => {
    fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
    const value = fake();
    const res = run(SET_ENV, ['BILT_CLIENT_SECRET'], value, { GIT_CEILING_DIRECTORIES: path.dirname(root) });
    expect(res.status).toBe(3);
    expect(fs.existsSync(envPath())).toBe(false);
    expectNoLeak(res, value);
  });

  it('prints a code, not the error, when the write fails', () => {
    if (process.getuid?.() === 0) return; // root ignores folder permissions
    const value = fake();
    fs.chmodSync(root, 0o555);
    try {
      const res = setEnv('BILT_CLIENT_SECRET', value);
      expect(res.status).toBe(1);
      expect(res.stdout).toBe('');
      expect(res.stderr).toMatch(/unexpected error \((EACCES|EPERM)\)/);
      expectNoLeak(res, value);
    } finally {
      fs.chmodSync(root, 0o755);
    }
    expect(fs.existsSync(envPath())).toBe(false);
    expect(leftovers()).toEqual([]);
  });
});

describe('set-env hidden prompt (pseudo-terminal)', () => {
  // Types into the prompt through a pty, the way a person would. Needs python3
  // for the pty; skipped where that is not available.
  const PTY_DRIVER = `
import os, pty, select, sys, time
script, root, keys = sys.argv[1], sys.argv[2], bytes.fromhex(sys.argv[3])
pid, fd = pty.fork()
if pid == 0:
    os.execvp(sys.argv[4], [sys.argv[4], script, 'BILT_CLIENT_SECRET', '--root', root])
out = b''
def drain(seconds):
    global out
    end = time.time() + seconds
    while time.time() < end:
        ready, _, _ = select.select([fd], [], [], 0.05)
        if ready:
            try:
                out += os.read(fd, 4096)
            except OSError:
                return
        if b'Enter when done' in out and seconds > 5:
            return
drain(15)
for i in range(len(keys)):
    os.write(fd, keys[i:i+1])
    time.sleep(0.01)
drain(1.0)
_, status = os.waitpid(pid, 0)
drain(0.2)
sys.stdout.write(out.decode('utf8', 'replace'))
sys.exit(os.waitstatus_to_exitcode(status))
`;
  const hasPty = process.platform !== 'win32' && spawnSync('python3', ['-c', 'import pty'], { encoding: 'utf8' }).status === 0;

  function typeInto(keys: string): Run {
    const res = spawnSync('python3', ['-c', PTY_DRIVER, SET_ENV, root, Buffer.from(keys, 'utf8').toString('hex'), process.execPath], {
      encoding: 'utf8',
      env: cleanEnv({ TERM: 'xterm' }),
      timeout: 50_000,
    });
    return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  }

  it.skipIf(!hasPty)('shows nothing while typing; Backspace and arrow keys do not end up in the value', () => {
    const head = fake('typed');
    const tail = fake('tail');
    // two wrong characters removed with Backspace, then an Up-arrow, then Enter
    const res = typeInto(`${head}ZZ\u007f\u007f\u001b[A${tail}\r`);
    expect(res.status, res.stdout).toBe(0);
    expect(readEnv().BILT_CLIENT_SECRET).toBe(head + tail);
    expect(res.stdout).toContain('Value for BILT_CLIENT_SECRET');
    expect(res.stdout).toContain(`set BILT_CLIENT_SECRET (${(head + tail).length} chars)`);
    expectNoLeak(res, head);
    expectNoLeak(res, tail);
    expect(fs.statSync(envPath()).mode & 0o777).toBe(0o600);
  });

  it.skipIf(!hasPty)('Ctrl-C cancels with exit 130 and writes nothing', () => {
    const typed = fake('typed');
    const res = typeInto(`${typed}\u0003`);
    expect(res.status, res.stdout).toBe(130);
    expect(fs.existsSync(envPath())).toBe(false);
    expectNoLeak(res, typed);
  });
});

describe('check-env', () => {
  it('prints names with set or missing, and never a value', () => {
    const secret = fake('secret');
    const id = fake('id');
    const stray = fake('stray');
    expect(setEnv('BILT_CLIENT_SECRET', secret).status).toBe(0);
    expect(setEnv('BILT_CLIENT_ID', id).status).toBe(0);
    fs.appendFileSync(envPath(), `${stray}=abc\n`); // a mangled line: its "name" must not be shown
    const res = run(CHECK_ENV, []);
    expect(res.status).toBe(0);
    expect(res.stdout).toMatch(/^BILT_CLIENT_SECRET\s+set$/m);
    expect(res.stdout).toMatch(/^BILT_CLIENT_ID\s+set$/m);
    expect(res.stdout).toMatch(/^BILT_TOKEN_URL\s+missing$/m);
    expect(res.stdout).toMatch(/^BACKED_STORE\s+missing$/m);
    expect(res.stdout).toContain('1 other entry');
    for (const value of [secret, id, stray]) expectNoLeak(res, value);
    expect(res.stdout).not.toContain(String(secret.length));
  });

  it('works with no .env file', () => {
    const res = run(CHECK_ENV, []);
    expect(res.status).toBe(0);
    expect(res.stdout).toMatch(/^BILT_MODE\s+missing$/m);
  });

  it('marks a name the shell environment already provides', () => {
    const shell = fake('shell');
    const res = run(CHECK_ENV, [], '', { BILT_CLIENT_ID: shell });
    expect(res.stdout).toMatch(/^BILT_CLIENT_ID\s+set \(from the shell environment\)$/m);
    expectNoLeak(res, shell);
  });

  it('says whether Bilt would be stub or staging, with the blocking names (when the config module imports)', () => {
    const secret = fake('secret');
    const lines = () => run(CHECK_ENV, []).stdout;
    expect(lines()).toMatch(/^Bilt mode: (stub|not checked)/m);
    if (lines().includes('Bilt mode: not checked')) return; // fallback branch: table only

    expect(setEnv('BILT_MODE', 'staging').status).toBe(0);
    expect(setEnv('BILT_CLIENT_SECRET', secret).status).toBe(0);
    expect(setEnv('BILT_TOKEN_URL', 'http://not-https.example.test/token').status).toBe(0);
    let out = lines();
    expect(out).toMatch(/^Bilt mode: stub/m);
    expect(out).toMatch(/^\s+BILT_CLIENT_ID: missing$/m);
    // The three URLs default to the spec's staging hosts when unset, so they never block staging.
    expect(out).not.toMatch(/^\s+BILT_API_BASE_URL:/m);
    expect(out).not.toMatch(/^\s+BILT_CHECKOUT_HOST:/m);
    expect(out).toMatch(/^\s+BILT_TOKEN_URL: not an https URL$/m);
    expect(out).not.toMatch(/^\s+BILT_CLIENT_SECRET:/m);
    expect(out.includes(secret)).toBe(false);
    expect(out.includes('not-https.example.test')).toBe(false);

    // An https URL on some other host is still not staging, and is not printed.
    expect(setEnv('BILT_TOKEN_URL', 'https://lookalike.example.test/token').status).toBe(0);
    out = lines();
    expect(out).toMatch(/^Bilt mode: stub/m);
    expect(out).toMatch(/^\s+BILT_TOKEN_URL: /m);
    expect(out.includes('example.test')).toBe(false);

    // The public staging URLs printed in .env.example (not secrets).
    expect(setEnv('BILT_TOKEN_URL', 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token').status).toBe(0);
    expect(setEnv('BILT_API_BASE_URL', 'https://staging.partnerapi.biltrewards.com').status).toBe(0);
    expect(setEnv('BILT_CHECKOUT_HOST', 'https://staging.biltrewards.com').status).toBe(0);
    expect(setEnv('BILT_CLIENT_ID', fake('id')).status).toBe(0);
    out = lines();
    expect(out).toMatch(/^Bilt mode: staging$/m);
    expect(out.includes(secret)).toBe(false);
    expect(out.includes('biltrewards')).toBe(false);
  });
});

describe('dev-server .env loader (scripts/load-dev-env.ts)', () => {
  // Runs in its own Node process so this test never changes vitest's process.env.
  function runLoader(body: string, extraEnv: Record<string, string> = {}) {
    const code = `import { loadDevEnv, devEnvLogLine } from ${JSON.stringify(LOADER)};\nconst root = ${JSON.stringify(root)};\n${body}`;
    const res = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      encoding: 'utf8',
      env: cleanEnv(extraEnv),
      timeout: 20_000,
    });
    return { status: res.status, stdout: res.stdout ?? '', stderr: res.stderr ?? '' };
  }

  it('loads names from .env, never overrides the real environment, and logs names only', () => {
    const secret = fake('secret');
    const fromFile = fake('file');
    const fromShell = fake('shell');
    const stray = fake('stray');
    expect(setEnv('BILT_CLIENT_SECRET', secret).status).toBe(0);
    expect(setEnv('BILT_CLIENT_ID', fromFile).status).toBe(0);
    fs.appendFileSync(envPath(), `${stray}=abc\n`);
    const res = runLoader(
      `const r = loadDevEnv(root);
       console.log(devEnvLogLine(r));
       console.log(JSON.stringify({
         secretOk: process.env.BILT_CLIENT_SECRET === ${JSON.stringify(secret)},
         shellKept: process.env.BILT_CLIENT_ID === ${JSON.stringify(fromShell)},
         loaded: r.loaded.includes('BILT_CLIENT_SECRET') && !r.loaded.includes('BILT_CLIENT_ID'),
         kept: r.kept,
       }));`,
      { BILT_CLIENT_ID: fromShell },
    );
    expect(res.status, res.stderr).toBe(0);
    const [logLine, json] = res.stdout.trim().split('\n');
    expect(JSON.parse(json)).toEqual({ secretOk: true, shellKept: true, loaded: true, kept: ['BILT_CLIENT_ID'] });
    expect(logLine).toContain('BILT_CLIENT_SECRET');
    expect(logLine).toContain('left alone: BILT_CLIENT_ID');
    expect(logLine).toContain('1 not in .env.example');
    for (const value of [secret, fromFile, fromShell, stray]) expectNoLeak(res, value);
  });

  it('picks up a changed value when the dev server restarts in the same process', () => {
    const first = fake('first');
    const second = fake('second');
    expect(setEnv('BILT_CLIENT_SECRET', first).status).toBe(0);
    const res = runLoader(
      `import { spawnSync } from 'node:child_process';
       loadDevEnv(root);
       const a = process.env.BILT_CLIENT_SECRET === ${JSON.stringify(first)};
       const s = spawnSync(process.execPath, [${JSON.stringify(SET_ENV)}, 'BILT_CLIENT_SECRET', '--root', root], { input: ${JSON.stringify(second)} });
       loadDevEnv(root);
       const b = process.env.BILT_CLIENT_SECRET === ${JSON.stringify(second)};
       spawnSync(process.execPath, [${JSON.stringify(SET_ENV)}, 'BILT_CLIENT_SECRET', '--unset', '--root', root]);
       loadDevEnv(root);
       console.log(JSON.stringify({ a, set: s.status, b, gone: process.env.BILT_CLIENT_SECRET === undefined }));`,
    );
    expect(res.status, res.stderr).toBe(0);
    expect(JSON.parse(res.stdout.trim())).toEqual({ a: true, set: 0, b: true, gone: true });
    expectNoLeak(res, first);
    expectNoLeak(res, second);
  });

  it('reports a missing .env without failing', () => {
    const res = runLoader('console.log(devEnvLogLine(loadDevEnv(root)));');
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain('no .env file');
  });
});

describe('nothing from .env can reach the browser bundle', () => {
  it('no declared name uses a prefix Vite could expose to client code', () => {
    const example = fs.readFileSync(path.join(REPO, '.env.example'), 'utf8');
    const names = [...example.matchAll(/^\s*(?:#\s*)?([A-Z][A-Z0-9_]{1,63})\s*=/gm)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(name.startsWith('VITE_')).toBe(false);
      expect(name.startsWith('BACKED_PUBLIC_')).toBe(false);
    }
  });

  it('vite.config.ts keeps Vite away from .env and off the default VITE_ prefix', () => {
    const config = fs.readFileSync(path.join(REPO, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/envDir:\s*false/);
    expect(config).toMatch(/envPrefix:\s*'BACKED_PUBLIC_'/);
    expect(config).toContain('process.env.VITEST');
  });
});
