import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { donate } from '../../netlify/functions/_lib/core/index';
import {
  createFileStore, createMemoryStore, encodeKeyForFile, getStore, resetState, resolveStoreKind, sessionKey, setStoreForTests, withState,
} from '../../netlify/functions/_lib/store/index';
import type { Store } from '../../netlify/functions/_lib/store/index';
import type { DemoState } from '../../shared/types';
import { FRIDGE, key, PANTRY, stubMember } from './helpers';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A store that is slow on purpose, so overlapping calls really interleave, and that counts writes. */
function slowStore(delayMs = 15): Store & { sets: number; gets: number } {
  const inner = createMemoryStore();
  const store = {
    sets: 0,
    gets: 0,
    async get(k: string) {
      store.gets += 1;
      await sleep(delayMs);
      return inner.get(k);
    },
    async set(k: string, v: string) {
      store.sets += 1;
      await sleep(delayMs);
      return inner.set(k, v);
    },
    async delete(k: string) {
      return inner.delete(k);
    },
  };
  return store;
}

async function connect(sessionId: string): Promise<void> {
  await withState(sessionId, (state) => ({ state: { ...state, member: stubMember() }, result: null }));
}

async function read(sessionId: string): Promise<DemoState> {
  return withState(sessionId, (state) => ({ state, result: state }));
}

let tempDirs: string[] = [];
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'backed-l1-store-'));
  tempDirs.push(dir);
  return dir;
}

beforeEach(() => {
  setStoreForTests(createMemoryStore());
});

afterEach(async () => {
  setStoreForTests(null);
  vi.unstubAllEnvs();
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true });
  tempDirs = [];
});

describe('memory store', () => {
  it('round-trips, overwrites and deletes', async () => {
    const store = createMemoryStore();
    expect(await store.get('session/abc')).toBeNull();
    await store.set('session/abc', '{"a":1}');
    expect(await store.get('session/abc')).toBe('{"a":1}');
    await store.set('session/abc', '{"a":2}');
    expect(await store.get('session/abc')).toBe('{"a":2}');
    await store.delete('session/abc');
    expect(await store.get('session/abc')).toBeNull();
    await store.delete('session/abc'); // deleting a missing key is fine
  });
});

describe('file store', () => {
  it('round-trips, overwrites and deletes, one file per key', async () => {
    const dir = await tempDir();
    const store = createFileStore(path.join(dir, 'nested', 'data')); // created on first write
    expect(await store.get('session/abc')).toBeNull();
    await store.set('session/abc', '{"a":1}');
    await store.set('session/def', 'second');
    expect(await store.get('session/abc')).toBe('{"a":1}');
    await store.set('session/abc', '{"a":2}');
    expect(await store.get('session/abc')).toBe('{"a":2}');
    expect(await store.get('session/def')).toBe('second');

    const files = (await readdir(path.join(dir, 'nested', 'data'))).sort();
    expect(files).toEqual(['session%2Fabc.json', 'session%2Fdef.json']); // no temp files left behind
    expect(await readFile(path.join(dir, 'nested', 'data', 'session%2Fabc.json'), 'utf8')).toBe('{"a":2}');

    await store.delete('session/abc');
    expect(await store.get('session/abc')).toBeNull();
    await store.delete('session/abc');
  });

  it('a second store on the same directory sees the data (it is on disk)', async () => {
    const dir = await tempDir();
    await createFileStore(dir).set('k', 'v');
    expect(await createFileStore(dir).get('k')).toBe('v');
  });

  it('encodes keys so a key can never leave the data directory', async () => {
    const dir = await tempDir();
    const data = path.join(dir, 'data');
    const store = createFileStore(data);
    const hostile = ['../escape', '..', '/etc/hosts', 'a/../../b', 'x\\y', 'k'.repeat(400)];
    for (const k of hostile) {
      expect(encodeKeyForFile(k)).toMatch(/^[A-Za-z0-9_%-]+\.json$/);
      await store.set(k, `value:${k.length}`);
      expect(await store.get(k)).toBe(`value:${k.length}`);
    }
    expect(await readdir(dir)).toEqual(['data']);
    expect(await readdir(data)).toHaveLength(hostile.length);
    expect(() => encodeKeyForFile('')).toThrow();
  });

  it('concurrent writes to one key leave one complete value', async () => {
    const dir = await tempDir();
    const store = createFileStore(dir);
    const values = Array.from({ length: 20 }, (_, i) => JSON.stringify({ i, pad: 'x'.repeat(2000) }));
    await Promise.all(values.map((v) => store.set('session/abc', v)));
    expect(values).toContain(await store.get('session/abc'));
    expect(await readdir(dir)).toEqual(['session%2Fabc.json']);
  });
});

describe('getStore selection', () => {
  beforeEach(() => setStoreForTests(null));

  it('defaults to the memory store under vitest', async () => {
    vi.stubEnv('BACKED_STORE', '');
    expect(resolveStoreKind()).toBe('memory');
    const a = getStore();
    await a.set('k', 'v');
    expect(await getStore().get('k')).toBe('v');
    await a.delete('k');
  });

  it('BACKED_STORE=file uses BACKED_DATA_DIR', async () => {
    const dir = await tempDir();
    vi.stubEnv('BACKED_STORE', 'file');
    vi.stubEnv('BACKED_DATA_DIR', dir);
    expect(resolveStoreKind()).toBe('file');
    await getStore().set('session/abc', 'on-disk');
    expect(await readdir(dir)).toEqual(['session%2Fabc.json']);
  });

  it('outside vitest: file by default, blobs when the Netlify Blobs context is present', () => {
    vi.stubEnv('BACKED_STORE', '');
    vi.stubEnv('VITEST', '');
    vi.stubEnv('NETLIFY_BLOBS_CONTEXT', '');
    expect(resolveStoreKind()).toBe('file');
    vi.stubEnv('NETLIFY_BLOBS_CONTEXT', 'e30=');
    expect(resolveStoreKind()).toBe('blobs');
    vi.stubEnv('BACKED_STORE', 'memory'); // an explicit choice wins
    expect(resolveStoreKind()).toBe('memory');
  });

  it('refuses an unknown BACKED_STORE value', () => {
    vi.stubEnv('BACKED_STORE', 'redis');
    expect(() => getStore()).toThrow(/BACKED_STORE/);
  });

  it('setStoreForTests forces a store', () => {
    const mine = createMemoryStore();
    setStoreForTests(mine);
    expect(getStore()).toBe(mine);
  });
});

describe('withState', () => {
  /** Everything in a state except the clock-based values of a seed (`seededAt`, each `endsAt`). */
  const numbers = (state: DemoState) => ({ ...state, seededAt: '', campaigns: state.campaigns.map((c) => ({ ...c, endsAt: '' })) });

  it('a read of a new session returns the seed and writes nothing', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    const first = await read('session-one');
    expect(first.campaigns).toHaveLength(6);
    expect(first.campaigns[0].pointsRaised).toBe(34300);
    expect(first.member).toBeNull();
    expect(store.sets).toBe(0); // a fresh seed that nobody changed is not saved
    expect(await store.get(sessionKey('session-one'))).toBeNull();

    // Seeded in memory but never written: the next read is the same seed again.
    const again = await read('session-one');
    expect(numbers(again)).toEqual(numbers(first));
    expect(store.sets).toBe(0);

    // Many different new ids: still nothing written.
    for (let i = 0; i < 5; i += 1) await read(`session-random-${i}`);
    expect(store.sets).toBe(0);
  });

  it('the first real change of a new session writes the full document once, and it is kept', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    await read('session-one');
    await connect('session-one');
    expect(store.sets).toBe(1);
    const saved = JSON.parse((await store.get(sessionKey('session-one'))) as string) as DemoState;
    expect(saved.version).toBe(1);
    expect(saved.campaigns).toHaveLength(6);
    expect(saved.member?.id).toBe('demo-member');

    const first = await read('session-one');
    const again = await read('session-one');
    expect(again.seededAt).toBe(first.seededAt);
    expect(again).toEqual(first);
    expect(again).toEqual(saved);
    expect(store.sets).toBe(1); // a pure read writes nothing
  });

  it('a donate on a new session writes once and the next read sees it', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    const raised = await withState('session-new', (state) => {
      const out = donate({ ...state, member: stubMember() }, { campaignId: PANTRY, memberId: 'demo-member', points: 100, idempotencyKey: key(1) }, new Date());
      return { state: out.state, result: out.campaign.pointsRaised };
    });
    expect(raised).toBe(34400);
    expect(store.sets).toBe(1);
    const after = await read('session-new');
    expect(after.campaigns[0].pointsRaised).toBe(34400);
    expect(after.donations).toHaveLength(1);
    expect(after.member?.pointsBalance).toBe(12300);
    expect(store.sets).toBe(1);
  });

  it('a change made in place to a fresh seed is saved', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    await withState('session-new', (state) => {
      state.auth.pendingState = 'nonce-1';
      return { state, result: null };
    });
    expect(store.sets).toBe(1);
    expect((await read('session-new')).auth.pendingState).toBe('nonce-1');
  });

  it('overlapping first writes of a new session both land', async () => {
    const store = slowStore();
    setStoreForTests(store);
    await Promise.all([
      withState('session-new', (state) => ({ state: { ...state, member: stubMember() }, result: null })),
      withState('session-new', (state) => ({ state: { ...state, auth: { ...state.auth, returnTo: '/second' } }, result: null })),
      read('session-new'),
    ]);
    const after = await read('session-new');
    expect(after.member?.id).toBe('demo-member');
    expect(after.auth.returnTo).toBe('/second');
    expect(store.sets).toBe(2);
  });

  it('a new session whose function throws writes nothing', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    await expect(
      withState('session-new', () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(store.sets).toBe(0);
  });

  it('saves the state the function returns and returns its result', async () => {
    await connect('session-one');
    const points = await withState('session-one', (state) => {
      const out = donate(state, { campaignId: PANTRY, memberId: 'demo-member', points: 100, idempotencyKey: key(1) }, new Date());
      return { state: out.state, result: out.campaign.pointsRaised };
    });
    expect(points).toBe(34400);
    const after = await read('session-one');
    expect(after.campaigns[0].pointsRaised).toBe(34400);
    expect(after.member?.pointsBalance).toBe(12300);
  });

  it('keeps sessions apart', async () => {
    await connect('session-one');
    expect((await read('session-one')).member?.id).toBe('demo-member');
    expect((await read('session-two')).member).toBeNull();
  });

  it('serialises calls for one session: two overlapping donations both land', async () => {
    setStoreForTests(slowStore(15));
    await connect('session-one');
    const give = (n: number) =>
      withState('session-one', async (state) => {
        await sleep(10);
        const out = donate(state, { campaignId: FRIDGE, memberId: 'demo-member', points: 100, idempotencyKey: key(n) }, new Date());
        return { state: out.state, result: out.donation.id };
      });
    const ids = await Promise.all([give(1), give(2)]);
    expect(new Set(ids).size).toBe(2);
    const after = await read('session-one');
    expect(after.donations).toHaveLength(2);
    expect(after.campaigns.find((c) => c.id === FRIDGE)?.pointsRaised).toBe(8600 + 200);
    expect(after.campaigns.find((c) => c.id === FRIDGE)?.supporterCount).toBe(18); // one new supporter, counted once
    expect(after.campaigns.find((c) => c.id === FRIDGE)?.sponsor?.matchUsedCents).toBe(3600); // one match, not two
    expect(after.member?.pointsBalance).toBe(12200);
  });

  it('the slow store really does lose an update without the queue (so the test above can fail)', async () => {
    const store = slowStore(15);
    const k = sessionKey('session-raw');
    await store.set(k, JSON.stringify({ n: 0 }));
    const unsafe = async () => {
      const doc = JSON.parse((await store.get(k)) as string) as { n: number };
      await sleep(10);
      await store.set(k, JSON.stringify({ n: doc.n + 1 }));
    };
    await Promise.all([unsafe(), unsafe()]);
    expect(JSON.parse((await store.get(k)) as string).n).toBe(1); // one update lost
  });

  it('twelve overlapping updates all land, in order', async () => {
    setStoreForTests(slowStore(2));
    const order: number[] = [];
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        withState('session-one', (state) => {
          order.push(i);
          return { state: { ...state, auth: { ...state.auth, returnTo: `${state.auth.returnTo ?? ''}${i},` } }, result: null };
        }),
      ),
    );
    expect(order).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect((await read('session-one')).auth.returnTo).toBe('0,1,2,3,4,5,6,7,8,9,10,11,');
  });

  it('saves nothing when the function throws, and the next call still runs', async () => {
    const store = slowStore(1);
    setStoreForTests(store);
    await connect('session-one');
    const before = await store.get(sessionKey('session-one'));
    const setsBefore = store.sets;

    await expect(
      withState('session-one', (state) => {
        state.campaigns[0].pointsRaised = 49999; // even a change made in place must not survive
        state.member = null;
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(withState('session-one', async () => Promise.reject(new Error('async boom')))).rejects.toThrow('async boom');

    expect(store.sets).toBe(setsBefore);
    expect(await store.get(sessionKey('session-one'))).toBe(before);
    const after = await read('session-one');
    expect(after.campaigns[0].pointsRaised).toBe(34300);
    expect(after.member?.id).toBe('demo-member');
  });

  it('refuses to save something that is not a state', async () => {
    await connect('session-one');
    await expect(withState('session-one', () => ({ state: { version: 2 } as unknown as DemoState, result: null }))).rejects.toThrow();
    expect((await read('session-one')).member?.id).toBe('demo-member');
  });

  it('saves a change made in place when the same object is returned', async () => {
    await withState('session-one', (state) => {
      state.auth.pendingState = 'nonce-1';
      return { state, result: null };
    });
    expect((await read('session-one')).auth.pendingState).toBe('nonce-1');
  });

  it('reads a corrupt or wrong-version document as a fresh seed, and replaces it at the next change', async () => {
    const inner = createMemoryStore();
    let sets = 0;
    const store: Store = { get: (k) => inner.get(k), set: (k, v) => ((sets += 1), inner.set(k, v)), delete: (k) => inner.delete(k) };
    setStoreForTests(store);
    const bad = ['{not json', '"a string"', 'null', '[]', JSON.stringify({ version: 2, campaigns: [] }), JSON.stringify({ version: 1, campaigns: 'x' })];
    for (const [i, doc] of bad.entries()) {
      const id = `session-bad-${i}`;
      await inner.set(sessionKey(id), doc);
      const state = await read(id);
      expect(state.version).toBe(1);
      expect(state.campaigns).toHaveLength(6);
      expect(state.campaigns[0].pointsRaised).toBe(34300);
      expect(state.member).toBeNull();
      expect(sets).toBe(0); // a read never writes, even over a bad document

      await connect(id); // the next change replaces the bad document with a full, valid one
      expect(sets).toBe(1);
      const saved = JSON.parse((await inner.get(sessionKey(id))) as string) as DemoState;
      expect(saved.version).toBe(1);
      expect(saved.campaigns).toHaveLength(6);
      expect(saved.campaigns[0].pointsRaised).toBe(34300);
      expect(saved.member?.id).toBe('demo-member');
      expect(await read(id)).toEqual(saved);
      sets = 0;
    }
  });
});

describe('resetState', () => {
  it('writes a fresh seed and returns it', async () => {
    await connect('session-one');
    await withState('session-one', (state) => {
      const out = donate(state, { campaignId: PANTRY, memberId: 'demo-member', points: 100, idempotencyKey: key(1) }, new Date());
      return { state: out.state, result: null };
    });
    const fresh = await resetState('session-one');
    expect(fresh.member).toBeNull();
    expect(fresh.donations).toEqual([]);
    expect(fresh.campaigns[0].pointsRaised).toBe(34300);
    expect(await read('session-one')).toEqual(fresh);
  });

  it('waits its turn behind a call in flight', async () => {
    setStoreForTests(slowStore(10));
    await connect('session-one');
    const slow = withState('session-one', async (state) => {
      await sleep(20);
      return { state: { ...state, auth: { returnTo: '/late' } }, result: null };
    });
    const reset = resetState('session-one');
    await Promise.all([slow, reset]);
    const after = await read('session-one');
    expect(after.auth).toEqual({}); // the reset ran last and was not overwritten
    expect(after.member).toBeNull();
  });
});
