// Turns a tool result (whose shape Bilt has not published) into ONE short
// display value, or nothing. Every function here is pure and defensive: it
// takes `unknown`, never throws, and returns only a short cleaned string.
//
// `describeShape` is the opposite view, for the diagnostics file: key NAMES
// and value TYPES, never values.
import { isRecord } from './transport';

export type DisplayKind = 'points' | 'rewards' | 'tier' | 'first_name';

export interface Display {
  kind: DisplayKind;
  label: string;
  value: string;
}

export const LABELS = {
  points: 'Bilt points balance (live, read-only)',
  rewards: 'Rewards balance (live, read-only)',
  tier: 'Status tier (live)',
  firstName: 'First name (live)',
  offers: 'Offers for you (live)',
  none: 'Bilt account',
} as const;
export const SIGNED_IN_VALUE = 'Signed in';

const MAX_TEXT_BYTES = 1024 * 1024;
const MAX_NODES = 2000;

function tryJson(text: string): unknown {
  const trimmed = text.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_TEXT_BYTES) return undefined;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

function firstText(result: unknown): string | null {
  if (!isRecord(result) || !Array.isArray(result.content)) return null;
  for (const item of result.content) {
    if (isRecord(item) && item.type === 'text' && typeof item.text === 'string') return item.text;
  }
  return null;
}

/** Where a value may be: `structuredContent` first, then JSON inside the first text item (MCP-NOTES.md section 2). */
export function resultPayloads(result: unknown): unknown[] {
  const out: unknown[] = [];
  if (!isRecord(result)) return out;
  if (isRecord(result.structuredContent) || Array.isArray(result.structuredContent)) out.push(result.structuredContent);
  const text = firstText(result);
  if (text !== null) {
    const parsed = tryJson(text);
    if (parsed !== undefined) out.push(parsed);
  }
  return out;
}

export type ToolResultError = 'access_not_enabled' | 'rate_limited' | 'declined' | 'tool_error' | 'bad_result';

/**
 * Bilt's docs: tool errors come back as a result with `isError: true` and a
 * code like `[RATE_LIMITED]`; a declined request returns `success: false`
 * plus `error_code`, "so check the result body, not just the error flag"
 * (MCP-NOTES.md section 5). Returns a fixed code, or null when the result is usable.
 */
export function toolResultError(result: unknown): ToolResultError | null {
  if (!isRecord(result)) return 'bad_result';
  const codes: string[] = [];
  let declined = false;
  for (const payload of resultPayloads(result)) {
    if (!isRecord(payload)) continue;
    if (payload.success === false) declined = true;
    if (typeof payload.error_code === 'string' && payload.error_code.length > 0) {
      declined = true;
      codes.push(payload.error_code.slice(0, 100));
    }
  }
  const text = firstText(result) ?? '';
  const bracket = /\[([A-Z][A-Z0-9_]{1,63})\]/.exec(text.slice(0, 2000));
  if (bracket) codes.push(bracket[1]);
  const isError = result.isError === true;
  if (codes.some((c) => c.includes('ACCESS_NOT_ENABLED'))) return 'access_not_enabled';
  if (!isError && !declined) return null;
  if (codes.some((c) => c.includes('RATE_LIMITED'))) return 'rate_limited';
  return isError ? 'tool_error' : 'declined';
}

// ---------------------------------------------------------------- walking

interface Leaf {
  key: string;
  nkey: string;
  /** Normalised keys of the objects above this one. */
  path: string[];
  value: unknown;
}

function norm(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Breadth first over objects only (arrays are lists of things, not "the" value), so shallow keys come first. */
function leaves(root: unknown, maxDepth = 4): Leaf[] {
  const out: Leaf[] = [];
  if (!isRecord(root)) return out;
  let level: { node: Record<string, unknown>; path: string[] }[] = [{ node: root, path: [] }];
  for (let depth = 0; depth <= maxDepth && level.length > 0; depth += 1) {
    const next: typeof level = [];
    for (const { node, path } of level) {
      for (const [key, value] of Object.entries(node)) {
        if (out.length >= MAX_NODES) return out;
        const nkey = norm(key);
        out.push({ key, nkey, path, value });
        if (isRecord(value)) next.push({ node: value, path: [...path, nkey] });
      }
    }
    level = next;
  }
  return out;
}

// ---------------------------------------------------------------- points

// A key about something other than the current balance.
const NOT_CURRENT = /earn|pending|expir|lifetime|redeem|spent|transfer|bonus|multipl|histor|year|month|limit|needed|required|next|threshold|progress|goal/;
// Money, not points: a card or cash balance must never be shown as a points balance.
const MONEY = /cash|card|credit|statement|dollar|usd|cents|amount|payment/;
const PLAIN_POINTS = new Set(['points', 'totalpoints', 'availablepoints', 'currentpoints', 'pointstotal', 'pointsavailable', 'biltpoints', 'rewardspoints', 'rewardpoints']);

function wholeNumber(value: unknown): number | null {
  let n: number | null = null;
  if (typeof value === 'number') n = value;
  else if (typeof value === 'string' && /^(\d{1,3}(,\d{3})+|\d{1,10})$/.test(value.trim())) n = Number(value.trim().replace(/,/g, ''));
  if (n === null || !Number.isFinite(n) || !Number.isInteger(n) || n < 0 || n > 10_000_000_000) return null;
  return n;
}

function pointsFrom(all: Leaf[]): Display | null {
  const moneyAbove = (leaf: Leaf) => leaf.path.some((p) => MONEY.test(p));
  const usable = (leaf: Leaf) => !NOT_CURRENT.test(leaf.nkey) && !MONEY.test(leaf.nkey) && !moneyAbove(leaf) && wholeNumber(leaf.value) !== null;
  const rules: { test: (leaf: Leaf) => boolean; kind: 'points' | 'rewards' }[] = [
    { kind: 'points', test: (l) => l.nkey.includes('point') && l.nkey.includes('balance') },
    // A bare "balance" counts only under something named for points.
    { kind: 'points', test: (l) => l.nkey.includes('balance') && l.path.some((p) => p.includes('point')) },
    { kind: 'points', test: (l) => PLAIN_POINTS.has(l.nkey) },
    { kind: 'rewards', test: (l) => l.nkey.includes('reward') && l.nkey.includes('balance') },
  ];
  for (const rule of rules) {
    const hit = all.find((leaf) => rule.test(leaf) && usable(leaf));
    if (hit) {
      const n = wholeNumber(hit.value) as number;
      return rule.kind === 'points'
        ? { kind: 'points', label: LABELS.points, value: `${n.toLocaleString('en-US')} pts` }
        : { kind: 'rewards', label: LABELS.rewards, value: n.toLocaleString('en-US') };
    }
  }
  return null;
}

// ---------------------------------------------------------------- tier and name

const GENERIC_STATUS = new Set(['active', 'inactive', 'ok', 'success', 'error', 'enabled', 'disabled', 'pending', 'true', 'false', 'open', 'closed', 'none', 'unknown', 'valid', 'invalid']);
const NOT_THE_TIER = /next|progress|needed|until|expir|date|id$|point|threshold|qualif|url|image|icon|color|benefit/;
const STATUS_KEYS = new Set(['status', 'memberstatus', 'membershipstatus', 'elitestatus', 'statuslevel', 'statusname', 'biltstatus']);
const NOT_MEMBER_STATUS = /card|payment|reserv|booking|order|autopay|rent|delivery|class|offer|transaction|loyalty|partner|match/;

function cleanWord(value: unknown, allowDigits: boolean): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length === 0 || text.length > 40) return null;
  const ok = allowDigits ? /^\p{L}[\p{L}\p{N} .'+&-]*$/u.test(text) : /^\p{L}[\p{L} .'-]*$/u.test(text);
  return ok ? text : null;
}

function tierFrom(all: Leaf[], toolName: string): Display | null {
  const named = (value: unknown): string | null => {
    const direct = cleanWord(value, true);
    if (direct) return direct;
    if (!isRecord(value)) return null;
    return cleanWord(value.name, true) ?? cleanWord(value.displayName, true) ?? cleanWord(value.label, true) ?? cleanWord(value.title, true);
  };
  for (const leaf of all) {
    if (!leaf.nkey.includes('tier') || NOT_THE_TIER.test(leaf.nkey)) continue;
    const tier = named(leaf.value);
    if (tier && !GENERIC_STATUS.has(tier.toLowerCase())) return { kind: 'tier', label: LABELS.tier, value: tier };
  }
  // A bare "status" is only a tier when the tool is about the member, and it is near the top.
  if (!/status|tier|point|member|profile|reward/i.test(toolName)) return null;
  for (const leaf of all) {
    if (!STATUS_KEYS.has(leaf.nkey) || leaf.path.length > 1 || leaf.path.some((p) => NOT_MEMBER_STATUS.test(p))) continue;
    const tier = cleanWord(leaf.value, true);
    if (tier && !GENERIC_STATUS.has(tier.toLowerCase())) return { kind: 'tier', label: LABELS.tier, value: tier };
  }
  return null;
}

const FIRST_NAME_KEYS = new Set(['firstname', 'givenname', 'preferredname', 'preferredfirstname']);

function firstNameFrom(all: Leaf[]): Display | null {
  for (const leaf of all) {
    if (!FIRST_NAME_KEYS.has(leaf.nkey)) continue;
    const name = cleanWord(leaf.value, false);
    if (name) return { kind: 'first_name', label: LABELS.firstName, value: name };
  }
  return null;
}

/**
 * One display value from a tool result, in this order: a numeric points
 * balance, else a status tier, else a first name. Null when none is found.
 */
export function extractDisplay(result: unknown, toolName: string): Display | null {
  const sets = resultPayloads(result).map((payload) => leaves(payload));
  for (const all of sets) {
    const points = pointsFrom(all);
    if (points) return points;
  }
  for (const all of sets) {
    const tier = tierFrom(all, toolName);
    if (tier) return tier;
  }
  for (const all of sets) {
    const name = firstNameFrom(all);
    if (name) return name;
  }
  return null;
}

// ---------------------------------------------------------------- token claims

/** The payload of a JWT, decoded WITHOUT checking its signature. Null when the value is not a JWT. */
function jwtPayload(token: unknown): Record<string, unknown> | null {
  if (typeof token !== 'string' || token.length > 16_384) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * `given_name` from a token, and nothing else. No signature check: the token
 * came straight from the guide's token endpoint over TLS in this same
 * request, and the value is only shown back to the person who signed in. It
 * is never used to decide who they are or what they may do.
 */
export function givenNameFromJwt(token: unknown): string | null {
  const payload = jwtPayload(token);
  return payload ? cleanWord(payload.given_name, false) : null;
}

/** The claim NAMES in a token (never values), or null when it is not a JWT. */
export function jwtClaimNames(token: unknown): string[] | null {
  const payload = jwtPayload(token);
  return payload ? Object.keys(payload).map(maskKey).slice(0, 80) : null;
}

// ---------------------------------------------------------------- offers

/** How many offers a `get_offers` result holds, when a count can be derived. */
export function offersCount(result: unknown): number | null {
  const valid = (n: number): number | null => (Number.isInteger(n) && n >= 0 && n <= 10_000 ? n : null);
  for (const payload of resultPayloads(result)) {
    if (Array.isArray(payload)) return valid(payload.length);
    if (!isRecord(payload)) continue;
    const all = leaves(payload, 2);
    const offers = all.find((leaf) => leaf.nkey.includes('offer') && Array.isArray(leaf.value));
    if (offers) return valid((offers.value as unknown[]).length);
    const list = all.find((leaf) => leaf.path.length === 0 && ['items', 'results', 'data'].includes(leaf.nkey) && Array.isArray(leaf.value));
    if (list) return valid((list.value as unknown[]).length);
  }
  return null;
}

// ---------------------------------------------------------------- shapes (diagnostics)

/** A key is kept only when it looks like a field name; anything id-like is masked. */
export function maskKey(key: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]{0,48}$/.test(key) && !/\d{4,}/.test(key) ? key : '<masked>';
}

/** Key names and value types, never values, down to `depth` levels of keys. */
export function describeShape(value: unknown, depth = 3): unknown {
  if (value === null) return 'null';
  if (Array.isArray(value)) return { type: 'array', items: value.length === 0 ? 'empty' : describeShape(value[0], depth) };
  if (isRecord(value)) {
    if (depth <= 0) return 'object';
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value).slice(0, 60)) out[maskKey(key)] = describeShape(inner, depth - 1);
    return out;
  }
  return typeof value;
}

/**
 * The shape of a tool result: its own keys, then `structuredContent` and the
 * JSON inside its first text item each described on their own, so the wrapper
 * does not use up a level of depth.
 */
export function describeResult(result: unknown): { result: unknown; structured: unknown; textJson: unknown } {
  const text = firstText(result);
  const parsed = text === null ? undefined : tryJson(text);
  const structured = isRecord(result) ? result.structuredContent : undefined;
  return {
    result: describeShape(result, 3),
    structured: structured === undefined ? 'none' : describeShape(structured, 3),
    textJson: parsed === undefined ? (text === null ? 'no_text' : 'not_json') : describeShape(parsed, 3),
  };
}
