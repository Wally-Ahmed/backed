// Which ONE Member MCP tool may be called, and which may never be.
//
// The sign-in holds a token whose only scope can also book, cancel and freeze
// a card (docs/bilt/MCP-NOTES.md section 6 item 2). So this file is the least
// privilege: a hard deny that no configuration can lift, and an automatic pick
// that additionally needs the tool's own annotation `readOnlyHint: true`. A
// name that merely sounds like a read ("get_...", "list_...") is not enough:
// a name is free text, and a tool called `get_bonus` can still enroll, claim
// or apply something.
import { isRecord } from './transport';

/** The six tools Bilt's docs say take action (MCP-NOTES.md section 1). Never called. */
export const HARD_DENY_NAMES: readonly string[] = [
  'make_reservation',
  'cancel_dining_reservation',
  'book_fitness_class',
  'cancel_fitness_classes_booking',
  'freeze_bilt_card',
  'unfreeze_bilt_card',
];

/** Any tool whose name contains one of these (case-insensitive) is never called. */
export const HARD_DENY_WORDS: readonly string[] = [
  'make',
  'cancel',
  'book',
  'freeze',
  'unfreeze',
  'pay',
  'transfer',
  'redeem',
  'purchase',
  'create',
  'update',
  'delete',
  'set',
  'send',
  'add',
  'remove',
  // Verbs that act without sounding destructive.
  'apply',
  'claim',
  'enrol', // enroll, enrol, enrollment
  'register',
  'activate', // also deactivate, reactivate
  'sync',
  'adjust',
  'submit',
  'reserve',
  'order',
  'buy',
  'spend',
  'withdraw',
  'deposit',
  'charge',
  'refund',
  'donate',
  'gift',
  'write',
  'modify',
  'change', // also exchange
  'revoke',
  'approve',
  'confirm',
  'subscribe', // also unsubscribe
  'reset',
  'lock', // also unlock, block
];

/** The one read tool Bilt's docs name (MCP-NOTES.md section 1). */
export const OFFERS_TOOL = 'get_offers';

// Names about lists of activity rather than one balance: only the strict
// "points" + "balance" rule may pick these.
const LIST_WORDS = new Set([
  'history',
  'transaction',
  'transactions',
  'earning',
  'earnings',
  'activity',
  'partner',
  'partners',
  'bonus',
  'bonuses',
  'statement',
  'statements',
  'search',
  'availability',
]);

const NAME_RE = /^[A-Za-z0-9_.\-/]{1,128}$/;
const MAX_TOOLS = 300;

export interface ToolInfo {
  name: string;
  description: string;
  /** Input-schema property names. */
  properties: string[];
  /** Required argument names; null when the tool has no usable input schema. */
  required: string[] | null;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
}

export type DenyReason = 'denied_name' | 'denied_word' | 'denied_annotation';
export type ToolVerdict = DenyReason | 'no_schema' | 'needs_arguments' | 'no_read_only_hint' | 'no_match' | 'eligible';
export type PickRule = 'configured' | 'points_balance' | 'rewards_balance' | 'status_tier' | 'member_profile';
export type PickFailure = 'configured_denied' | 'configured_not_listed' | 'configured_needs_arguments' | 'no_candidate';

function strings(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= 128).slice(0, max);
}

/** Keeps only what selection and diagnostics need from a `tools/list` page. Anything malformed is dropped. */
export function parseTools(raw: unknown): ToolInfo[] {
  if (!Array.isArray(raw)) return [];
  const out: ToolInfo[] = [];
  for (const item of raw) {
    if (out.length >= MAX_TOOLS) break;
    if (!isRecord(item) || typeof item.name !== 'string' || !NAME_RE.test(item.name)) continue;
    const schema = item.inputSchema;
    let required: string[] | null = null;
    let properties: string[] = [];
    if (isRecord(schema)) {
      if (schema.required === undefined) required = [];
      else if (Array.isArray(schema.required) && schema.required.every((r) => typeof r === 'string')) required = strings(schema.required, 100);
      properties = isRecord(schema.properties) ? Object.keys(schema.properties).filter((k) => k.length <= 128).slice(0, 100) : [];
    }
    const tool: ToolInfo = {
      name: item.name,
      description: typeof item.description === 'string' ? item.description.replace(/\s+/g, ' ').trim().slice(0, 500) : '',
      properties,
      required,
    };
    if (isRecord(item.annotations)) {
      if (typeof item.annotations.readOnlyHint === 'boolean') tool.readOnlyHint = item.annotations.readOnlyHint;
      if (typeof item.annotations.destructiveHint === 'boolean') tool.destructiveHint = item.annotations.destructiveHint;
    }
    out.push(tool);
  }
  return out;
}

/** True for a name on the hard deny list or containing a denied word. No configuration lifts this. */
export function nameIsDenied(name: string): DenyReason | null {
  const lower = name.toLowerCase();
  if (HARD_DENY_NAMES.includes(lower)) return 'denied_name';
  if (HARD_DENY_WORDS.some((word) => lower.includes(word))) return 'denied_word';
  return null;
}

/** The hard deny: by name, by word, or because the tool's own annotations say it is not read-only or is destructive. */
export function denyReason(tool: Pick<ToolInfo, 'name' | 'readOnlyHint' | 'destructiveHint'>): DenyReason | null {
  const byName = nameIsDenied(tool.name);
  if (byName) return byName;
  if (tool.readOnlyHint === false || tool.destructiveHint === true) return 'denied_annotation';
  return null;
}

function tokens(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0);
}

/**
 * The only positive sign accepted for an automatic pick: the tool's own
 * annotations say `readOnlyHint: true`. Absent or false is not enough.
 */
function declaredReadOnly(tool: ToolInfo): boolean {
  return tool.readOnlyHint === true;
}

function match(tool: ToolInfo): { rule: PickRule; score: number } | null {
  const t = tokens(tool.name);
  const has = (word: string) => t.some((token) => token === word || token === `${word}s`);
  const description = tool.description.toLowerCase();
  const listLike = t.some((token) => LIST_WORDS.has(token));
  if (has('point') && has('balance')) return { rule: 'points_balance', score: 100 };
  if (listLike) return null;
  if (has('point')) return { rule: 'points_balance', score: 90 };
  if (has('reward') && has('balance')) return { rule: 'rewards_balance', score: 85 };
  if (has('tier')) return { rule: 'status_tier', score: 80 };
  if (has('profile') || (has('member') && (has('summary') || has('info') || has('detail') || has('account') || has('status')))) {
    return { rule: 'member_profile', score: 75 };
  }
  if (has('account') && has('summary')) return { rule: 'member_profile', score: 72 };
  if (/points?\s+balance/.test(description)) return { rule: 'points_balance', score: 70 };
  if (/rewards?\s+balance/.test(description)) return { rule: 'rewards_balance', score: 60 };
  if (/status\s+tier/.test(description)) return { rule: 'status_tier', score: 55 };
  if (/member(ship)?\s+profile/.test(description)) return { rule: 'member_profile', score: 50 };
  return null;
}

function verdictFor(tool: ToolInfo): { verdict: ToolVerdict; rule?: PickRule; score?: number } {
  const denied = denyReason(tool);
  if (denied) return { verdict: denied };
  if (tool.required === null) return { verdict: 'no_schema' };
  if (tool.required.length > 0) return { verdict: 'needs_arguments' };
  const matched = match(tool);
  if (!matched) return { verdict: 'no_match' };
  if (!declaredReadOnly(tool)) return { verdict: 'no_read_only_hint' };
  return { verdict: 'eligible', ...matched };
}

export interface Choice {
  tool: ToolInfo | null;
  rule: PickRule | null;
  /** Why nothing was chosen; null when a tool was. */
  failure: PickFailure | null;
  /** One fixed verdict per listed tool, for the diagnostics file. */
  verdicts: Record<string, ToolVerdict>;
}

/**
 * Picks at most one tool.
 * - `configured` (env BILT_MCP_MEMBER_TOOL): exactly that tool, if it is
 *   listed, takes no required arguments and is not on the hard deny.
 * - Otherwise (the automatic pick) the best-scoring listed tool that passes
 *   the hard deny, is annotated `readOnlyHint: true`, takes no required
 *   arguments, and whose name or description clearly indicates a points
 *   balance, rewards balance, status tier or member profile. Without the
 *   annotation nothing is picked automatically, whatever the name says.
 */
export function chooseTool(tools: ToolInfo[], configured?: string): Choice {
  const verdicts: Record<string, ToolVerdict> = {};
  let best: { tool: ToolInfo; rule: PickRule; score: number } | null = null;
  for (const tool of tools) {
    const v = verdictFor(tool);
    verdicts[tool.name] = v.verdict;
    if (v.verdict !== 'eligible' || v.rule === undefined || v.score === undefined) continue;
    const better =
      !best ||
      v.score > best.score ||
      (v.score === best.score && (tool.name.length < best.tool.name.length || (tool.name.length === best.tool.name.length && tool.name < best.tool.name)));
    if (better) best = { tool, rule: v.rule, score: v.score };
  }

  const wanted = typeof configured === 'string' ? configured.trim() : '';
  if (wanted.length > 0) {
    if (nameIsDenied(wanted)) return { tool: null, rule: null, failure: 'configured_denied', verdicts };
    const tool = tools.find((t) => t.name === wanted);
    if (!tool) return { tool: null, rule: null, failure: 'configured_not_listed', verdicts };
    if (denyReason(tool)) return { tool: null, rule: null, failure: 'configured_denied', verdicts };
    if (tool.required === null || tool.required.length > 0) return { tool: null, rule: null, failure: 'configured_needs_arguments', verdicts };
    return { tool, rule: 'configured', failure: null, verdicts };
  }

  if (!best) return { tool: null, rule: null, failure: 'no_candidate', verdicts };
  return { tool: best.tool, rule: best.rule, failure: null, verdicts };
}

/** `get_offers` may be called with no arguments only if it is listed, not denied and needs none. */
export function offersToolUsable(tools: ToolInfo[]): 'ok' | 'not_listed' | 'denied' | 'needs_arguments' {
  const tool = tools.find((t) => t.name === OFFERS_TOOL);
  if (!tool) return 'not_listed';
  if (denyReason(tool)) return 'denied';
  if (tool.required === null || tool.required.length > 0) return 'needs_arguments';
  return 'ok';
}
