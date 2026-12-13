// L1 replaces this file. Helper names are fixed by BUILD-PLAN.md "Store" section.
import type { Member, PublicMember } from '../../../shared/types';

export function sessionIdFrom(_req: Request): string {
  throw new Error('not implemented: L1');
}

export function json(_body: unknown, _status?: number): Response {
  throw new Error('not implemented: L1');
}

export function errorResponse(_err: unknown): Response {
  throw new Error('not implemented: L1');
}

export async function readJson(_req: Request): Promise<unknown> {
  throw new Error('not implemented: L1');
}

export function toPublicMember(_member: Member | null): PublicMember | null {
  throw new Error('not implemented: L1');
}
