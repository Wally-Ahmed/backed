import type { DemoState, Member } from '../../shared/types';
import { seedState } from '../../netlify/functions/_lib/core/index';

export const NOW = new Date('2026-12-13T12:00:00.000Z');
export const LATER = new Date('2026-12-14T09:30:00.000Z');
export const DAY_MS = 24 * 60 * 60 * 1000;

export const PANTRY = 'christopher-street-pantry';
export const FRIDGE = 'barrow-street-fridge';
export const ROBOTICS = 'perry-robotics-fee';
export const SHELTER = 'carmine-shelter-meals';

export function stubMember(overrides: Partial<Member> = {}): Member {
  return { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400, ...overrides };
}

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) deepFreeze(v);
  }
  return value;
}

/** A deep-frozen seeded state with the stub member connected: any mutation by the core throws. */
export function connectedState(member: Member | null = stubMember()): DemoState {
  return deepFreeze({ ...seedState(NOW), member });
}

export function campaignOf(state: DemoState, id: string) {
  const c = state.campaigns.find((x) => x.id === id);
  if (!c) throw new Error(`no campaign ${id}`);
  return c;
}

export function key(n: number | string): string {
  return `idem-key-${n}`.padEnd(12, '0');
}

export function catchErr(fn: () => unknown): { code?: string; status?: number; fields?: Record<string, string>; message?: string; name?: string } {
  try {
    fn();
  } catch (err) {
    return err as { code?: string; status?: number; fields?: Record<string, string>; message?: string; name?: string };
  }
  throw new Error('expected the call to throw');
}
