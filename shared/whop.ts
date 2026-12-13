// Backed Partners: the Whop sponsor gate. Pure logic shared by the
// `whop-access` function and the Sponsor page, so both are testable in node.
//
// The rule: a Whop problem never locks a screen that works today.
//   - no WHOP_API_KEY            -> open (gate off)
//   - Whop error, timeout, 5xx   -> open (flagged 'error')
//   - Whop has_access true       -> open (member)
//   - Whop has_access false/404  -> upsell
//   - key set, no username yet   -> upsell
// On the client, a failed call to `whop-access` itself also opens.

export const WHOP_PLAN_NAME = 'Backed Partners';
export const WHOP_PLAN_PRICE = '$29/mo';
export const WHOP_DEMO_LABEL = 'Whop sandbox/demo';

export type WhopGate = 'open' | 'upsell';
/** off = no key; demo = labeled simulator; whop = a real access check; error = Whop failed, failed open. */
export type WhopSource = 'off' | 'demo' | 'whop' | 'error';
export type WhopReason = 'gate_off' | 'no_user' | 'member' | 'not_member' | 'unknown_user' | 'whop_error' | 'demo_member' | 'demo_none';

export interface WhopAccessResponse {
  gate: WhopGate;
  source: WhopSource;
  reason: WhopReason;
  /** Hosted Whop checkout for the plan, or null when none is configured. */
  checkoutUrl: string | null;
  /** Whop's access_level when a real check ran ('customer' | 'admin' | 'no_access'). */
  accessLevel?: string;
  /** The username or user_ id that was checked (echoed, already validated). */
  user?: string;
}

/** What the server learned, before it becomes a gate decision. */
export type WhopCheck =
  | { kind: 'no_key' }
  | { kind: 'no_user' }
  | { kind: 'ok'; hasAccess: boolean; accessLevel?: string }
  | { kind: 'not_found' }
  | { kind: 'error' }
  | { kind: 'demo'; member: boolean };

export function decideWhopGate(check: WhopCheck): Pick<WhopAccessResponse, 'gate' | 'source' | 'reason'> {
  switch (check.kind) {
    case 'no_key':
      return { gate: 'open', source: 'off', reason: 'gate_off' };
    case 'demo':
      return check.member ? { gate: 'open', source: 'demo', reason: 'demo_member' } : { gate: 'upsell', source: 'demo', reason: 'demo_none' };
    case 'no_user':
      return { gate: 'upsell', source: 'whop', reason: 'no_user' };
    case 'ok':
      return check.hasAccess === true ? { gate: 'open', source: 'whop', reason: 'member' } : { gate: 'upsell', source: 'whop', reason: 'not_member' };
    case 'not_found':
      return { gate: 'upsell', source: 'whop', reason: 'unknown_user' };
    case 'error':
    default:
      return { gate: 'open', source: 'error', reason: 'whop_error' };
  }
}

const USER_ID_RE = /^user_[A-Za-z0-9]{4,40}$/;
const USERNAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,39}$/;

/** A Whop username (an optional leading @ is dropped) or a user_ id; null when it is not one. */
export function normalizeWhopUser(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().replace(/^@/, '');
  if (USER_ID_RE.test(s) || USERNAME_RE.test(s)) return s;
  return null;
}

/** What the Sponsor page shows. Anything other than a clear 'upsell' answer shows the calculator. */
export type WhopClientState =
  | { status: 'loading'; slow?: boolean }
  | { status: 'failed' }
  | { status: 'ready'; response: WhopAccessResponse };

/** How long the page waits for the gate answer before it shows the calculator anyway. */
export const WHOP_GATE_WAIT_MS = 1500;

/**
 * 'pending' (title only) for up to WHOP_GATE_WAIT_MS while the first answer loads,
 * so a non-member never sees the paid calculator flash. After that, or on any
 * failure, the calculator. The upsell only on a clear upsell answer.
 */
export function sponsorView(state: WhopClientState): 'calculator' | 'upsell' | 'pending' {
  if (state.status === 'loading') return state.slow ? 'calculator' : 'pending';
  if (state.status === 'failed') return 'calculator';
  return state.response.gate === 'upsell' ? 'upsell' : 'calculator';
}
