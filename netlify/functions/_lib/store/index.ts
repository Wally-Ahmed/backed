// Backed store (leg L1): one JSON document per demo session behind a key-value interface.
//
// Which store is used:
//   BACKED_STORE = memory | file | blobs   (explicit choice)
//   unset: memory under vitest; Netlify Blobs when the Netlify Blobs context is present; else file.
//
// The "running on Netlify" signal is the one the installed @netlify/blobs package itself reads
// to configure a store: `globalThis.netlifyBlobsContext` or the `NETLIFY_BLOBS_CONTEXT`
// environment value. Taken from the package source (v11); ASSUMED until the first deploy.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { DemoState } from '../../../../shared/types';
import { seedState } from '../core/index';

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export type StoreKind = 'memory' | 'file' | 'blobs';

const BLOBS_STORE_NAME = 'backed-demo';

// ---------------------------------------------------------------- memory

export function createMemoryStore(): Store {
  const map = new Map<string, string>();
  return {
    async get(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async set(key, value) {
      map.set(key, value);
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

// ---------------------------------------------------------------- file

/** Encodes a store key as one safe file name: no separators, no dots, no traversal. */
export function encodeKeyForFile(key: string): string {
  if (typeof key !== 'string' || key.length === 0) throw new Error('Store key must be a non-empty string');
  let out = '';
  for (const byte of Buffer.from(key, 'utf8')) {
    const ch = String.fromCharCode(byte);
    out += /[A-Za-z0-9_-]/.test(ch) ? ch : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;
  }
  if (out.length > 180) out = `h-${createHash('sha256').update(key, 'utf8').digest('hex')}`;
  return `${out}.json`;
}

export function createFileStore(dir: string): Store {
  const root = path.resolve(dir);
  const fileFor = (key: string): string => path.join(root, encodeKeyForFile(key));
  return {
    async get(key) {
      try {
        return await readFile(fileFor(key), 'utf8');
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw err;
      }
    },
    async set(key, value) {
      const file = fileFor(key);
      await mkdir(root, { recursive: true });
      // Atomic: write a uniquely named temp file in the same directory, then rename over the target.
      const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
      try {
        await writeFile(tmp, value, 'utf8');
        await rename(tmp, file);
      } catch (err) {
        await rm(tmp, { force: true }).catch(() => undefined);
        throw err;
      }
    },
    async delete(key) {
      await rm(fileFor(key), { force: true });
    },
  };
}

// ---------------------------------------------------------------- Netlify Blobs

interface BlobsLike {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  delete(key: string): Promise<void>;
}

/**
 * Netlify Blobs store. The package is imported only when a method runs, and the Blobs store
 * is looked up on every call, because Netlify provides the Blobs context per invocation.
 * Strong consistency: a read right after a write must see that write. The package refuses
 * strong consistency when the runtime context has no uncached URL (BlobsConsistencyError);
 * in that case this store logs once and carries on with the default (eventual) consistency,
 * because a demo that reads slightly stale data is better than one that fails every call.
 */
export function createBlobsStore(name: string = BLOBS_STORE_NAME): Store {
  let strong = true;
  const open = async (): Promise<BlobsLike> => {
    const mod = await import('@netlify/blobs');
    return (strong ? mod.getStore({ name, consistency: 'strong' }) : mod.getStore({ name })) as unknown as BlobsLike;
  };
  const run = async <T>(op: (blobs: BlobsLike) => Promise<T>): Promise<T> => {
    try {
      return await op(await open());
    } catch (err) {
      if (!strong || !(err instanceof Error) || err.name !== 'BlobsConsistencyError') throw err;
      strong = false;
      console.error('[backed] Netlify Blobs strong consistency is not available here; using eventual consistency');
      return op(await open());
    }
  };
  return {
    async get(key) {
      const value = await run((blobs) => blobs.get(key));
      return typeof value === 'string' ? value : null;
    },
    async set(key, value) {
      await run((blobs) => blobs.set(key, value));
    },
    async delete(key) {
      await run((blobs) => blobs.delete(key));
    },
  };
}

// ---------------------------------------------------------------- selection

function envValue(name: string): string | undefined {
  // Netlify's runtime exposes `Netlify.env`; plain Node (local dev, tests) has `process.env`.
  const netlify = (globalThis as { Netlify?: { env?: { get?: (n: string) => string | undefined } } }).Netlify;
  const fromNetlify = netlify?.env?.get?.(name);
  if (typeof fromNetlify === 'string' && fromNetlify.length > 0) return fromNetlify;
  const fromProcess = typeof process !== 'undefined' ? process.env[name] : undefined;
  return typeof fromProcess === 'string' && fromProcess.length > 0 ? fromProcess : undefined;
}

function hasNetlifyBlobsContext(): boolean {
  return Boolean((globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext) || Boolean(envValue('NETLIFY_BLOBS_CONTEXT'));
}

export function resolveStoreKind(): StoreKind {
  const explicit = envValue('BACKED_STORE');
  if (explicit !== undefined) {
    if (explicit === 'memory' || explicit === 'file' || explicit === 'blobs') return explicit;
    throw new Error('BACKED_STORE must be "memory", "file" or "blobs"');
  }
  if (envValue('VITEST')) return 'memory';
  if (hasNetlifyBlobsContext()) return 'blobs';
  return 'file';
}

let testStore: Store | null = null;
let memoryStore: Store | null = null;
let blobsStore: Store | null = null;
let fileStore: { dir: string; store: Store } | null = null;

/** Tests: pass a store to force it; pass null to go back to the env-based choice. */
export function setStoreForTests(store: Store | null): void {
  testStore = store;
}

export function getStore(): Store {
  if (testStore) return testStore;
  const kind = resolveStoreKind();
  if (kind === 'memory') {
    if (!memoryStore) memoryStore = createMemoryStore();
    return memoryStore;
  }
  if (kind === 'blobs') {
    if (!blobsStore) blobsStore = createBlobsStore();
    return blobsStore;
  }
  const dir = path.resolve(envValue('BACKED_DATA_DIR') ?? path.join(process.cwd(), '.data'));
  if (!fileStore || fileStore.dir !== dir) fileStore = { dir, store: createFileStore(dir) };
  return fileStore.store;
}

// ---------------------------------------------------------------- session state

export function sessionKey(sessionId: string): string {
  return `session/${sessionId}`;
}

function isDemoState(value: unknown): value is DemoState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === 1 &&
    typeof v.seededAt === 'string' &&
    Array.isArray(v.campaigns) &&
    Array.isArray(v.donations) &&
    Array.isArray(v.sponsorContributions) &&
    Array.isArray(v.checkouts) &&
    (v.member === null || (typeof v.member === 'object' && !Array.isArray(v.member))) &&
    typeof v.auth === 'object' &&
    v.auth !== null &&
    !Array.isArray(v.auth)
  );
}

function parseState(raw: string | null): DemoState | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isDemoState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// One promise chain per session id. In-process only: it stops two quick requests handled by
// the same process from losing an update. It does not coordinate separate function instances.
const chains = new Map<string, Promise<void>>();

function enqueue<T>(sessionId: string, task: () => Promise<T>): Promise<T> {
  const previous = chains.get(sessionId) ?? Promise.resolve();
  const run = previous.then(task); // `previous` never rejects (see `tail`)
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  chains.set(sessionId, tail);
  void tail.then(() => {
    if (chains.get(sessionId) === tail) chains.delete(sessionId);
  });
  return run;
}

/**
 * Load the session document (or seed it), run `fn`, save the state it returns, return its result.
 * Calls for one session run one after another. If `fn` throws, nothing is saved.
 * A missing, corrupt or wrong-version document is read as a fresh seed. That seed is saved
 * only once `fn` changes it: a read of a session id nobody has used writes nothing (on a
 * public deploy that would be one write per random id), and the first real change writes the
 * whole document. Until then every read builds the same seed again (same numbers; `seededAt`
 * and the seeded `endsAt` values follow the time of the read).
 */
export function withState<T>(
  sessionId: string,
  fn: (state: DemoState) => Promise<{ state: DemoState; result: T }> | { state: DemoState; result: T },
): Promise<T> {
  return enqueue(sessionId, async () => {
    const store = getStore();
    const key = sessionKey(sessionId);
    const raw = await store.get(key);
    const loaded = parseState(raw);
    const state = loaded ?? seedState(new Date());
    // What "unchanged" is measured against: the stored document, or the fresh seed when there
    // is no usable one. Taken before `fn` runs, because `fn` may change the state in place.
    const before = loaded === null ? JSON.stringify(state) : raw;
    const out = await fn(state);
    if (!out || !isDemoState(out.state)) throw new Error('withState: fn must return { state, result } with a valid state');
    // Compare serialised documents, so a change made in place is saved too, and a pure read writes nothing.
    const nextRaw = JSON.stringify(out.state);
    if (nextRaw !== before) await store.set(key, nextRaw);
    return out.result;
  });
}

/** Writes a fresh seed for the session (queued behind any call in flight) and returns it. */
export function resetState(sessionId: string): Promise<DemoState> {
  return enqueue(sessionId, async () => {
    const fresh = seedState(new Date());
    await getStore().set(sessionKey(sessionId), JSON.stringify(fresh));
    return fresh;
  });
}
