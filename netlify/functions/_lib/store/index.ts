// L1 replaces this file. Signatures are fixed by BUILD-PLAN.md "Store".
import type { DemoState } from '../../../../shared/types';

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export function getStore(): Store {
  throw new Error('not implemented: L1');
}

export async function withState<T>(
  _sessionId: string,
  _fn: (state: DemoState) => Promise<{ state: DemoState; result: T }> | { state: DemoState; result: T },
): Promise<T> {
  throw new Error('not implemented: L1');
}

export async function resetState(_sessionId: string): Promise<DemoState> {
  throw new Error('not implemented: L1');
}
