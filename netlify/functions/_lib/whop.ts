// Server side of the Backed Partners gate: one Whop access check.
// GET https://api.whop.com/api/v1/users/{id}/access/{resource_id}, Bearer API key
// (docs: https://docs.whop.com/api-reference/users/check-user-access).
// Never logs the key, the response body or the username: status codes only.
import { decideWhopGate, normalizeWhopUser } from '../../../shared/whop';
import type { WhopAccessResponse, WhopCheck } from '../../../shared/whop';

export const WHOP_DEFAULT_API_BASE = 'https://api.whop.com/api/v1';
export const WHOP_TIMEOUT_MS = 4000;
// Backed's real Whop ids (not secret): business biz_Lry0wvM36dB4fT, product
// "Backed Partners", $29/mo plan (unlisted). Env values override them when valid.
export const WHOP_DEFAULT_PRODUCT_ID = 'prod_2PCORG3flyaME';
export const WHOP_DEFAULT_PLAN_ID = 'plan_tD1dEZgxhF9bG';

type Env = Record<string, string | undefined>;

const PRODUCT_RE = /^(prod|exp|biz)_[A-Za-z0-9]{4,40}$/;
const PLAN_RE = /^plan_[A-Za-z0-9]{4,40}$/;

function isWhopHttps(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' || u.port !== '') return null;
    if (u.hostname !== 'whop.com' && !u.hostname.endsWith('.whop.com')) return null;
    return u;
  } catch {
    return null;
  }
}

/** The gate is on only with a key. The product is WHOP_PRODUCT_ID when valid, else Backed's product. */
export function whopConfig(env: Env): { key: string; resourceId: string; apiBase: string } | null {
  const key = env.WHOP_API_KEY?.trim();
  if (!key) return null;
  const fromEnv = env.WHOP_PRODUCT_ID?.trim();
  const resourceId = fromEnv && PRODUCT_RE.test(fromEnv) ? fromEnv : WHOP_DEFAULT_PRODUCT_ID;
  const base = isWhopHttps(env.WHOP_API_BASE_URL);
  return { key, resourceId, apiBase: base ? base.toString().replace(/\/+$/, '') : WHOP_DEFAULT_API_BASE };
}

/** WHOP_CHECKOUT_URL (https, on whop.com), else https://whop.com/checkout/<WHOP_PLAN_ID or Backed's plan>. */
export function whopCheckoutUrl(env: Env): string {
  const explicit = isWhopHttps(env.WHOP_CHECKOUT_URL);
  if (explicit) return explicit.toString();
  const plan = env.WHOP_PLAN_ID?.trim();
  return `https://whop.com/checkout/${plan && PLAN_RE.test(plan) ? plan : WHOP_DEFAULT_PLAN_ID}`;
}

export async function checkWhopAccess(
  cfg: { key: string; resourceId: string; apiBase: string },
  user: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = WHOP_TIMEOUT_MS,
): Promise<WhopCheck> {
  const url = `${cfg.apiBase}/users/${encodeURIComponent(user)}/access/${encodeURIComponent(cfg.resourceId)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${cfg.key}`, accept: 'application/json' },
      signal: ctrl.signal,
    });
    if (res.status === 404) return { kind: 'not_found' };
    if (!res.ok) {
      console.warn(`[whop] access check answered ${res.status}; gate fails open`);
      return { kind: 'error' };
    }
    const body = (await res.json().catch(() => null)) as { has_access?: unknown; access_level?: unknown } | null;
    if (!body || typeof body.has_access !== 'boolean') {
      console.warn('[whop] access check returned an unexpected shape; gate fails open');
      return { kind: 'error' };
    }
    const accessLevel = typeof body.access_level === 'string' ? body.access_level : undefined;
    return { kind: 'ok', hasAccess: body.has_access, accessLevel };
  } catch {
    console.warn(`[whop] access check failed (${ctrl.signal.aborted ? 'timeout' : 'network'}); gate fails open`);
    return { kind: 'error' };
  } finally {
    clearTimeout(timer);
  }
}

/** The whole decision for one request. `demo` is honored only while no key is set. */
export async function whopAccess(
  env: Env,
  params: { user?: string | null; demo?: string | null },
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: number; body: WhopAccessResponse | { error: { code: string; message: string } } }> {
  const checkoutUrl = whopCheckoutUrl(env);
  const cfg = whopConfig(env);
  if (!cfg) {
    const demo = params.demo === 'member' || params.demo === 'none' ? params.demo : null;
    const check: WhopCheck = demo ? { kind: 'demo', member: demo === 'member' } : { kind: 'no_key' };
    return { status: 200, body: { ...decideWhopGate(check), checkoutUrl } };
  }
  const rawUser = params.user ?? '';
  if (rawUser.trim() === '') return { status: 200, body: { ...decideWhopGate({ kind: 'no_user' }), checkoutUrl } };
  const user = normalizeWhopUser(rawUser);
  if (!user) {
    return { status: 400, body: { error: { code: 'BAD_WHOP_USER', message: 'Enter your Whop username (letters, digits, _ . -) or user_ id.' } } };
  }
  const check = await checkWhopAccess(cfg, user, fetchImpl);
  const body: WhopAccessResponse = { ...decideWhopGate(check), checkoutUrl, user };
  if (check.kind === 'ok' && check.accessLevel) body.accessLevel = check.accessLevel;
  return { status: 200, body };
}
