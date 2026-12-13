// Small helpers shared by the bilt-* function files.
import type { ApiError } from '../../../../shared/types';
import { DomainError } from '../core/index';
import { errorResponse, json, readJson } from '../http';
import { toDomainError } from './respond';

function apiError(code: string, message: string, status: number, headers?: Record<string, string>): Response {
  const body: ApiError = { error: { code, message } };
  const res = json(body, status);
  if (headers) for (const [key, value] of Object.entries(headers)) res.headers.set(key, value);
  return res;
}

export function methodNotAllowed(allowed: string[]): Response {
  return apiError('METHOD_NOT_ALLOWED', 'Method not allowed.', 405, { allow: allowed.join(', ') });
}

export function notFound(): Response {
  return apiError('NOT_FOUND', 'Not found.', 404);
}

/** The request body as a JSON object (400 BAD_JSON otherwise). */
export async function readObject(req: Request): Promise<Record<string, unknown>> {
  const body = await readJson(req);
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new DomainError('BAD_JSON', 'Request body must be a JSON object.', 400);
  }
  return body as Record<string, unknown>;
}

/** A required string field of at most `max` characters (400 BAD_REQUEST otherwise). */
export function requireString(input: Record<string, unknown>, field: string, max = 200): string {
  const value = input[field];
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new DomainError('BAD_REQUEST', `${field} is required.`, 400, { [field]: 'Required.' });
  }
  return value;
}

/** Error to response. Bilt-layer errors become a code and a short message; nothing from Bilt's body. */
export function failure(err: unknown): Response {
  return errorResponse(toDomainError(err));
}

/** 302 to a same-origin relative path. */
export function redirectTo(path: string): Response {
  return new Response(null, { status: 302, headers: { location: path, 'cache-control': 'no-store' } });
}
