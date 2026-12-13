// The Netlify Blobs wrapper, against a mocked @netlify/blobs package (no network, no Netlify).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const blobs = vi.hoisted(() => {
  const data = new Map<string, string>();
  const calls: Array<Record<string, unknown>> = [];
  const state = { failStrong: false };
  return { data, calls, state };
});

vi.mock('@netlify/blobs', () => ({
  getStore: (options: Record<string, unknown>) => {
    blobs.calls.push(options);
    const guard = () => {
      if (options.consistency === 'strong' && blobs.state.failStrong) {
        const err = new Error('strong consistency needs an uncached URL');
        err.name = 'BlobsConsistencyError';
        throw err;
      }
    };
    return {
      get: async (key: string) => {
        guard();
        return blobs.data.has(key) ? blobs.data.get(key) : null;
      },
      set: async (key: string, value: string) => {
        guard();
        blobs.data.set(key, value);
        return { modified: true };
      },
      delete: async (key: string) => {
        guard();
        blobs.data.delete(key);
      },
    };
  },
}));

import { createBlobsStore } from '../../netlify/functions/_lib/store/index';

beforeEach(() => {
  blobs.data.clear();
  blobs.calls.length = 0;
  blobs.state.failStrong = false;
});

describe('Netlify Blobs store wrapper', () => {
  it('does not touch the package until a method is called', () => {
    createBlobsStore();
    expect(blobs.calls).toEqual([]);
  });

  it('round-trips through a named store with strong consistency', async () => {
    const store = createBlobsStore();
    expect(await store.get('session/abc')).toBeNull();
    await store.set('session/abc', '{"a":1}');
    expect(await store.get('session/abc')).toBe('{"a":1}');
    await store.delete('session/abc');
    expect(await store.get('session/abc')).toBeNull();
    expect(blobs.calls.length).toBe(5); // looked up on every call
    for (const options of blobs.calls) expect(options).toEqual({ name: 'backed-demo', consistency: 'strong' });
  });

  it('falls back to the default consistency when strong is refused, and logs once', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    blobs.state.failStrong = true;
    const store = createBlobsStore();
    await store.set('k', 'v');
    expect(await store.get('k')).toBe('v');
    expect(logged).toHaveBeenCalledTimes(1);
    expect(blobs.calls.at(-1)).toEqual({ name: 'backed-demo' });
    logged.mockRestore();
  });

  it('passes other failures on', async () => {
    const store = createBlobsStore();
    blobs.data.get = () => {
      throw new Error('blobs unavailable');
    };
    blobs.data.set('k', 'v');
    await expect(store.get('k')).rejects.toThrow('blobs unavailable');
    delete (blobs.data as { get?: unknown }).get;
  });
});
