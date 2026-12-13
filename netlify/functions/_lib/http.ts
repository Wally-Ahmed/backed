// HTTP helpers shared by the functions (leg L1).
import { DEMO_SESSION_HEADER } from '../../../shared/types';
import type { ApiError, BiltInfo, Member, PublicMember } from '../../../shared/types';
import { getBiltAdapter } from './bilt/adapter';
import { DomainError } from './core/index';

const SESSION_RE = /^[A-Za-z0-9-]{8,64}$/;
export const MAX_BODY_BYTES = 20 * 1024;

/** The demo session id from the request header. Throws BAD_SESSION (400) when missing or malformed. */
export function sessionIdFrom(req: Request): string {
  const id = req.headers.get(DEMO_SESSION_HEADER);
  if (!id || !SESSION_RE.test(id)) {
    throw new DomainError('BAD_SESSION', `Header ${DEMO_SESSION_HEADER} must be 8 to 64 letters, digits or hyphens.`, 400);
  }
  return id;
}

export function json(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders },
  });
}

function asDomainError(err: unknown): { code: string; status: number; message: string; fields?: Record<string, string> } | null {
  if (err instanceof DomainError) return err;
  // The same class loaded twice (dev module reload) fails `instanceof`; accept its shape.
  if (typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'DomainError') {
    const e = err as { code?: unknown; status?: unknown; message?: unknown; fields?: unknown };
    if (typeof e.code === 'string' && typeof e.status === 'number' && typeof e.message === 'string') {
      return { code: e.code, status: e.status, message: e.message, fields: e.fields as Record<string, string> | undefined };
    }
  }
  return null;
}

/** DomainError becomes its status with an ApiError body. Anything else is a generic 500. */
export function errorResponse(err: unknown): Response {
  const domain = asDomainError(err);
  if (domain) {
    const status = Number.isInteger(domain.status) && domain.status >= 400 && domain.status <= 599 ? domain.status : 400;
    const body: ApiError = { error: { code: domain.code, message: domain.message } };
    if (domain.fields && Object.keys(domain.fields).length > 0) body.error.fields = domain.fields;
    return json(body, status);
  }
  console.error('[backed] internal error:', err instanceof Error ? err.message : 'non-error value thrown');
  const body: ApiError = { error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } };
  return json(body, 500);
}

/** Parses a JSON body. Invalid or empty JSON: BAD_JSON (400). Over 20 KB: TOO_LARGE (413). */
export async function readJson(req: Request): Promise<unknown> {
  const tooLarge = (): DomainError => new DomainError('TOO_LARGE', 'Request body is too large (limit 20 KB).', 413);
  const declared = Number(req.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw tooLarge();
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await req.arrayBuffer());
  } catch {
    throw new DomainError('BAD_JSON', 'Request body could not be read.', 400);
  }
  if (bytes.byteLength > MAX_BODY_BYTES) throw tooLarge();
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch {
    throw new DomainError('BAD_JSON', 'Request body must be valid JSON.', 400);
  }
}

/** Like readJson, and the body must be a JSON object. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new DomainError('BAD_JSON', 'Request body must be a JSON object.', 400);
  }
  return body as Record<string, unknown>;
}

/** Only the five public member fields; anything else on the stored member stays on the server. */
export function toPublicMember(member: Member | null): PublicMember | null {
  if (!member) return null;
  const out: PublicMember = { id: member.id, mode: member.mode, fieldLabel: member.fieldLabel, fieldValue: member.fieldValue };
  if (typeof member.pointsBalance === 'number') out.pointsBalance = member.pointsBalance;
  return out;
}

export function methodNotAllowed(allowed: string[] = []): Response {
  const body: ApiError = { error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' } };
  return json(body, 405, allowed.length > 0 ? { allow: allowed.join(', ') } : undefined);
}

const STUB_BILT: BiltInfo = { mode: 'stub', label: 'Bilt: demo stub, not connected to Bilt' };

/**
 * `{ mode, label }` for responses, from the Bilt adapter. Falls back to the stub label if the
 * adapter is not available, so these functions work on their own.
 */
export function biltInfo(): BiltInfo {
  try {
    const adapter = getBiltAdapter();
    if ((adapter.mode === 'stub' || adapter.mode === 'staging') && typeof adapter.label === 'string' && adapter.label.length > 0) {
      return { mode: adapter.mode, label: adapter.label };
    }
  } catch {
    // fall through to the stub label
  }
  return { ...STUB_BILT };
}
