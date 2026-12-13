/**
 * A same-app return path from the stub checkout query. Only a path starting with a single "/" is
 * accepted: no "//" (protocol-relative), no backslash, no scheme, no control characters. Anything
 * else becomes "/".
 */
export function safeReturnPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/';
  const p = raw;
  if (!p.startsWith('/') || p.startsWith('//')) return '/';
  if (p.includes('\\')) return '/';
  if (/[\u0000-\u001f\u007f]/.test(p)) return '/';
  try {
    const base = 'http://backed.invalid';
    if (new URL(p, base).origin !== base) return '/';
  } catch {
    return '/';
  }
  return p;
}

/** Query parameters that only ever carry a return outcome and must leave the address bar once read. */
export const RETURN_PARAM_NAMES = ['bilt', 'reason', 'checkout', 'sessionId', 'orderId'] as const;

/**
 * Pure helper behind the page's `takeReturnParams`: reads our one-shot return params from a
 * `location.search` string and returns the search string with every return param removed. This
 * includes the `sessionId` and `orderId` that Bilt's hosted checkout appends to the return URL.
 * Those two are removed but never returned, so a caller cannot show, log or store them.
 */
export function stripReturnParams(search: string): {
  bilt: string | null;
  reason: string | null;
  checkout: string | null;
  search: string;
} {
  const params = new URLSearchParams(search);
  const out = { bilt: params.get('bilt'), reason: params.get('reason'), checkout: params.get('checkout') };
  for (const name of RETURN_PARAM_NAMES) params.delete(name);
  const qs = params.toString();
  return { ...out, search: qs ? `?${qs}` : '' };
}
