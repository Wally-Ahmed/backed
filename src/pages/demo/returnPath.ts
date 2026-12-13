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
