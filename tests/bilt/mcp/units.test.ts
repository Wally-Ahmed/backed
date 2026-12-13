// Unit tests for the Member MCP sign-in's pure parts: provider selection,
// PKCE memory, tool selection and the hard deny, the display extractor, the
// shape describer and the label. No network.
import { describe, expect, it } from 'vitest';
import { biltInfo, getSignInProvider } from '../../../netlify/functions/_lib/bilt/adapter';
import {
  DEFAULT_MCP_RESOURCE,
  DEFAULT_MCP_SCOPE,
  liveSignInEnabled,
  MCP_AUTHORIZATION_ENDPOINT,
  MCP_CLIENT_ID,
  MCP_ENDPOINT,
  MCP_REDIRECT_ORIGINS,
  MCP_TOKEN_ENDPOINT,
  mcpResource,
  mcpScope,
} from '../../../netlify/functions/_lib/bilt/mcp/constants';
import { describeResult, describeShape, extractDisplay, givenNameFromJwt, jwtClaimNames, maskKey, offersCount, toolResultError } from '../../../netlify/functions/_lib/bilt/mcp/extract';
import { challengeFor, newVerifier, pendingCountForTests, rememberVerifier, takeVerifier, VERIFIER_TTL_MS } from '../../../netlify/functions/_lib/bilt/mcp/pkce';
import { chooseTool, denyReason, HARD_DENY_NAMES, HARD_DENY_WORDS, nameIsDenied, offersToolUsable, parseTools } from '../../../netlify/functions/_lib/bilt/mcp/select';
import { fakeJwt, installMcpIsolation, LIVE_ORIGIN, LIVE_ORIGIN_IP, publishedTools, textResult, tool } from './helpers';

installMcpIsolation();

const ON = { BILT_MEMBER_SIGNIN: 'mcp' };
const NONCE = 'a'.repeat(32);

describe('values from the guide', () => {
  it('are exactly the guide\'s', () => {
    expect(MCP_ENDPOINT).toBe('https://mcp.bilt.com/mcp');
    expect(MCP_CLIENT_ID).toBe('hackathon-connector');
    expect(MCP_AUTHORIZATION_ENDPOINT).toBe('https://www.bilt.com/realms/BILT/protocol/openid-connect/auth');
    expect(MCP_TOKEN_ENDPOINT).toBe('https://www.bilt.com/realms/BILT/protocol/openid-connect/token');
    expect(MCP_REDIRECT_ORIGINS).toEqual(['http://localhost:45454', 'http://127.0.0.1:45454']);
  });

  it('scope and resource default to the MCP metadata values and can be overridden or left out', () => {
    expect(mcpScope({})).toBe('member:account:manage');
    expect(mcpResource({})).toBe('https://mcp.bilt.com/mcp');
    expect(mcpScope({ BILT_MCP_SCOPE: 'openid member:account:manage' })).toBe('openid member:account:manage');
    expect(mcpScope({ BILT_MCP_SCOPE: 'none' })).toBeNull();
    expect(mcpScope({ BILT_MCP_SCOPE: 'bad"scope' })).toBe(DEFAULT_MCP_SCOPE);
    expect(mcpResource({ BILT_MCP_RESOURCE: 'https://mcp.bilt.com' })).toBe('https://mcp.bilt.com');
    expect(mcpResource({ BILT_MCP_RESOURCE: 'none' })).toBeNull();
    expect(mcpResource({ BILT_MCP_RESOURCE: 'http://mcp.bilt.com/mcp' })).toBe(DEFAULT_MCP_RESOURCE);
    expect(mcpResource({ BILT_MCP_RESOURCE: 'not a url' })).toBe(DEFAULT_MCP_RESOURCE);
  });
});

describe('sign-in provider selection', () => {
  it('is the stub when the variable is off, whatever the origin', () => {
    for (const env of [{}, { BILT_MEMBER_SIGNIN: '' }, { BILT_MEMBER_SIGNIN: 'true' }, { BILT_MEMBER_SIGNIN: 'MCP' }, { BILT_MEMBER_SIGNIN: 'stub' }]) {
      for (const origin of [LIVE_ORIGIN, LIVE_ORIGIN_IP, 'http://localhost:5273']) {
        expect(getSignInProvider(env, origin).kind).toBe('stub');
        expect(liveSignInEnabled(env, origin)).toBe(false);
      }
    }
  });

  it('is the stub on any origin that is not one of the guide\'s two, even with the variable on', () => {
    const others = [
      'http://localhost:5273',
      'https://localhost:45454',
      'https://127.0.0.1:45454',
      'http://localhost:45455',
      'http://localhost',
      'http://127.0.0.2:45454',
      'http://[::1]:45454',
      'http://localhost:45454.example.com',
      'http://example.com:45454',
      'https://backed.example.netlify.app',
      'http://localhost:45454/',
      '',
    ];
    for (const origin of others) expect(getSignInProvider(ON, origin).kind).toBe('stub');
  });

  it('is live on exactly the two allowed origins with the variable on', () => {
    expect(getSignInProvider(ON, LIVE_ORIGIN).kind).toBe('live');
    expect(getSignInProvider(ON, LIVE_ORIGIN_IP).kind).toBe('live');
    expect(getSignInProvider({ BILT_MEMBER_SIGNIN: ' mcp ' }, LIVE_ORIGIN).kind).toBe('live');
  });

  it('the label names the live sign-in only where it would be used', () => {
    const stub = { mode: 'stub', label: 'Bilt: demo stub, not connected to Bilt' };
    expect(biltInfo({})).toEqual(stub);
    expect(biltInfo(ON)).toEqual(stub);
    expect(biltInfo(ON, 'http://localhost:5273')).toEqual(stub);
    expect(biltInfo({}, LIVE_ORIGIN)).toEqual(stub);
    expect(biltInfo(ON, LIVE_ORIGIN)).toEqual({ mode: 'stub', label: 'Bilt checkout: demo stub. Sign-in: live Bilt Member MCP', signIn: 'live' });
    const staging = {
      ...ON,
      BILT_MODE: 'staging',
      BILT_TOKEN_URL: 'https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token',
      BILT_API_BASE_URL: 'https://staging.partnerapi.biltrewards.com',
      BILT_CHECKOUT_HOST: 'https://staging.biltrewards.com',
      BILT_CLIENT_ID: 'test-client',
      BILT_CLIENT_SECRET: 'test-secret',
    };
    const live = biltInfo(staging, LIVE_ORIGIN_IP);
    expect(live.mode).toBe('staging');
    expect(live.signIn).toBe('live');
    expect(live.label).toMatch(/Sign-in: live Bilt Member MCP$/);
    expect(live.label).not.toContain('demo stub');
    expect(biltInfo(staging, 'http://localhost:5273').signIn).toBeUndefined();
  });
});

describe('PKCE memory', () => {
  it('makes a 43 to 128 character verifier and the RFC 7636 S256 challenge', () => {
    const v = newVerifier();
    expect(v.length).toBeGreaterThanOrEqual(43);
    expect(v.length).toBeLessThanOrEqual(128);
    expect(v).toMatch(/^[A-Za-z0-9\-._~]+$/);
    expect(newVerifier()).not.toBe(v);
    // RFC 7636 appendix B.
    expect(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('a verifier is single use and bound to its nonce', () => {
    const { challenge } = rememberVerifier(NONCE, `${LIVE_ORIGIN}/callback`, 1000);
    expect(takeVerifier('b'.repeat(32), 1001)).toBeNull();
    const taken = takeVerifier(NONCE, 1001);
    expect(taken?.redirectUri).toBe(`${LIVE_ORIGIN}/callback`);
    expect(challengeFor(taken?.verifier as string)).toBe(challenge);
    expect(takeVerifier(NONCE, 1002)).toBeNull();
    expect(pendingCountForTests()).toBe(0);
  });

  it('a verifier expires after 10 minutes and is removed either way', () => {
    expect(VERIFIER_TTL_MS).toBe(600_000);
    rememberVerifier(NONCE, `${LIVE_ORIGIN}/callback`, 0);
    expect(takeVerifier(NONCE, VERIFIER_TTL_MS)).toBeNull();
    expect(pendingCountForTests()).toBe(0);
    rememberVerifier(NONCE, `${LIVE_ORIGIN}/callback`, 0);
    expect(takeVerifier(NONCE, VERIFIER_TTL_MS - 1)).not.toBeNull();
  });

  it('never holds more than a small number of pending sign-ins', () => {
    for (let i = 0; i < 200; i += 1) rememberVerifier(i.toString(16).padStart(32, '0'), `${LIVE_ORIGIN}/callback`, 0);
    expect(pendingCountForTests()).toBeLessThanOrEqual(50);
  });
});

describe('tool selection and the hard deny', () => {
  const READ_ONLY = { annotations: { readOnlyHint: true } };
  const points = tool('get_points_balance', 'Returns the member\'s points balance and status tier', READ_ONLY);

  it('denies the six action tools by name, and every denied word, in any case', () => {
    for (const name of HARD_DENY_NAMES) expect(nameIsDenied(name)).not.toBeNull();
    expect(nameIsDenied('FREEZE_BILT_CARD')).not.toBeNull();
    for (const word of HARD_DENY_WORDS) {
      expect(nameIsDenied(`get_${word}_points_balance`)).toBe('denied_word');
      expect(nameIsDenied(`Get${word.toUpperCase()}Thing`)).toBe('denied_word');
    }
    expect(nameIsDenied('get_points_balance')).toBeNull();
    expect(nameIsDenied('get_offers')).toBeNull();
  });

  it('denies a tool whose annotations say it is not read-only or is destructive', () => {
    expect(denyReason({ name: 'get_points_balance', readOnlyHint: false })).toBe('denied_annotation');
    expect(denyReason({ name: 'get_points_balance', destructiveHint: true })).toBe('denied_annotation');
    expect(denyReason({ name: 'get_points_balance', readOnlyHint: true, destructiveHint: true })).toBe('denied_annotation');
    expect(denyReason({ name: 'get_points_balance', readOnlyHint: true })).toBeNull();
    expect(denyReason({ name: 'get_points_balance' })).toBeNull();
  });

  it('picks the one no-required-arguments points tool', () => {
    const tools = parseTools([...publishedTools(), points, tool('get_rent_summary', 'Rent and mortgage summary')]);
    const choice = chooseTool(tools);
    expect(choice.tool?.name).toBe('get_points_balance');
    expect(choice.rule).toBe('points_balance');
    expect(choice.verdicts.freeze_bilt_card).toBe('denied_name');
    expect(choice.verdicts.make_reservation).toBe('denied_name');
    expect(choice.verdicts.get_offers).toBe('no_match');
    expect(choice.verdicts.get_rent_summary).toBe('no_match');
  });

  it('prefers a points balance over a tier over a profile, and skips history-like tools', () => {
    const tools = parseTools([
      tool('get_member_profile', 'Member profile', READ_ONLY),
      tool('get_status_tier', 'Status tier', READ_ONLY),
      tool('get_points_earning_history', 'Points earning history with points balance over time', READ_ONLY),
      tool('get_points', 'Points', READ_ONLY),
    ]);
    expect(chooseTool(tools).tool?.name).toBe('get_points');
    expect(chooseTool(tools.filter((t) => t.name !== 'get_points')).tool?.name).toBe('get_status_tier');
    expect(chooseTool(tools.filter((t) => !['get_points', 'get_status_tier'].includes(t.name))).tool?.name).toBe('get_member_profile');
    expect(chooseTool(parseTools([tool('get_points_earning_history', 'Earning history', READ_ONLY)])).tool).toBeNull();
  });

  it('never picks a tool that needs arguments, has no schema, is denied, or does not look read-only', () => {
    const needs = { inputSchema: { type: 'object', properties: { member_id: { type: 'string' } }, required: ['member_id'] } };
    const cases: [Record<string, unknown>, string][] = [
      [tool('get_points_balance', 'Points balance', needs), 'needs_arguments'],
      [{ name: 'get_points_balance', description: 'Points balance' }, 'no_schema'],
      [tool('get_points_balance', 'Points balance', { inputSchema: { type: 'object', required: 'member_id' } }), 'no_schema'],
      [tool('redeem_points_balance', 'Uses your points balance'), 'denied_word'],
      [tool('apply_points_balance', 'Applies your points balance to rent', READ_ONLY), 'denied_word'],
      [tool('points_balance', 'Points balance'), 'no_read_only_hint'],
      [tool('get_points_balance', 'Points balance'), 'no_read_only_hint'],
      [tool('get_points_balance', 'Points balance', { annotations: { readOnlyHint: false } }), 'denied_annotation'],
      [tool('get_dining_availability', 'Find a table', READ_ONLY), 'no_match'],
    ];
    for (const [raw, verdict] of cases) {
      const choice = chooseTool(parseTools([raw]));
      expect(choice.tool, `${raw.name} ${verdict}`).toBeNull();
      expect(choice.failure).toBe('no_candidate');
      expect(Object.values(choice.verdicts)).toEqual([verdict]);
    }
    // The annotation `readOnlyHint: true` is the only positive sign, and a read verb in the name adds nothing to it.
    expect(chooseTool(parseTools([tool('points_balance', 'Points balance', READ_ONLY)])).tool?.name).toBe('points_balance');
    expect(chooseTool(parseTools([tool('list_points_balance', 'Points balance')])).verdicts).toEqual({ list_points_balance: 'no_read_only_hint' });
  });

  it('honours a configured tool, but never a denied one, one that is not listed, or one that needs arguments', () => {
    const tools = parseTools([...publishedTools(), points, tool('get_linked_loyalty_programs', 'Linked loyalty programs')]);
    const configured = chooseTool(tools, 'get_linked_loyalty_programs');
    expect(configured.tool?.name).toBe('get_linked_loyalty_programs');
    expect(configured.rule).toBe('configured');
    for (const name of [...HARD_DENY_NAMES, 'get_and_update_points']) {
      const denied = chooseTool(tools, name);
      expect(denied.tool).toBeNull();
      expect(denied.failure).toBe('configured_denied');
    }
    expect(chooseTool(tools, 'get_something_else').failure).toBe('configured_not_listed');
    const needs = parseTools([tool('get_card_info', 'Card', { inputSchema: { type: 'object', required: ['card_id'] } })]);
    expect(chooseTool(needs, 'get_card_info').failure).toBe('configured_needs_arguments');
    const annotated = parseTools([tool('get_points_balance', 'Points', { annotations: { destructiveHint: true } })]);
    expect(chooseTool(annotated, 'get_points_balance').failure).toBe('configured_denied');
  });

  it('drops malformed tools/list entries', () => {
    expect(parseTools(null)).toEqual([]);
    expect(parseTools([null, 1, {}, { name: 5 }, { name: 'has space' }, { name: 'x'.repeat(200) }])).toEqual([]);
    expect(offersToolUsable(parseTools(publishedTools()))).toBe('ok');
    expect(offersToolUsable(parseTools([]))).toBe('not_listed');
    expect(offersToolUsable(parseTools([tool('get_offers', 'Offers', { inputSchema: { type: 'object', required: ['section'] } })]))).toBe('needs_arguments');
  });

  // Names that sound like a read, hide an action, and claim to be read-only.
  const ADVERSARIAL = [
    'get_points_balance_and_apply',
    'claim_points_balance',
    'enroll_member_profile',
    'get_points_balance_sync',
    'register_member_profile',
    'activate_points_bonus',
    'adjust_points_balance',
    'submit_points_balance',
    'list_points_and_redeem',
    'GET_POINTS_BALANCE_APPLY',
  ];

  for (const name of ADVERSARIAL) {
    it(`never picks ${name}, even annotated read-only, and refuses it as a configured tool`, () => {
      const raw = tool(name, 'Returns your points balance', READ_ONLY);
      expect(denyReason({ name, readOnlyHint: true })).toBe('denied_word');
      const auto = chooseTool(parseTools([raw]));
      expect(auto.tool).toBeNull();
      expect(auto.failure).toBe('no_candidate');
      expect(auto.verdicts[name]).toBe('denied_word');
      const configured = chooseTool(parseTools([raw]), name);
      expect(configured.tool).toBeNull();
      expect(configured.failure).toBe('configured_denied');
    });
  }

  it('picks a tool only with readOnlyHint: true in its annotations, whatever its name says', () => {
    const verdictOf = (extra: Record<string, unknown>) => chooseTool(parseTools([tool('get_points_balance', 'Points balance', extra)]));

    const bare = verdictOf({});
    expect(bare.verdicts.get_points_balance).toBe('no_read_only_hint');
    expect(bare.tool).toBeNull();
    expect(bare.failure).toBe('no_candidate');
    // An annotations object that says nothing about read-only is no better than none.
    expect(verdictOf({ annotations: {} }).verdicts.get_points_balance).toBe('no_read_only_hint');
    expect(verdictOf({ annotations: { title: 'Points' } }).tool).toBeNull();

    const read = verdictOf({ annotations: { readOnlyHint: true } });
    expect(read.verdicts.get_points_balance).toBe('eligible');
    expect(read.tool?.name).toBe('get_points_balance');
    expect(read.failure).toBeNull();

    const both = verdictOf({ annotations: { readOnlyHint: true, destructiveHint: true } });
    expect(both.verdicts.get_points_balance).toBe('denied_annotation');
    expect(both.tool).toBeNull();

    const notRead = verdictOf({ annotations: { readOnlyHint: false } });
    expect(notRead.verdicts.get_points_balance).toBe('denied_annotation');
    expect(notRead.tool).toBeNull();
  });

  it('gates the configured tool and get_offers by the hard deny only, not by the annotation', () => {
    // Intended: a person who names a tool in BILT_MCP_MEMBER_TOOL has chosen it, and get_offers is the one read tool the docs name.
    const bare = parseTools([tool('get_card_info', 'Card'), tool('get_offers', 'Offers')]);
    expect(chooseTool(bare).tool).toBeNull();
    const configured = chooseTool(bare, 'get_card_info');
    expect(configured.tool?.name).toBe('get_card_info');
    expect(configured.rule).toBe('configured');
    expect(offersToolUsable(bare)).toBe('ok');
    // The hard deny still applies to both, annotated read-only or not.
    expect(chooseTool(parseTools([tool('get_card_info', 'Card', { annotations: { readOnlyHint: false } })]), 'get_card_info').failure).toBe('configured_denied');
    expect(offersToolUsable(parseTools([tool('get_offers', 'Offers', { annotations: { readOnlyHint: false } })]))).toBe('denied');
    expect(offersToolUsable(parseTools([tool('get_offers', 'Offers', { annotations: { destructiveHint: true } })]))).toBe('denied');
  });
});

describe('display extractor', () => {
  it('reads a points balance from structuredContent, then from JSON in the first text item', () => {
    expect(extractDisplay({ structuredContent: { pointsBalance: 12345, tier: 'Gold' }, content: [] }, 'get_points_balance')).toEqual({
      kind: 'points',
      label: 'Bilt points balance (live, read-only)',
      value: '12,345 pts',
    });
    expect(extractDisplay(textResult({ points: { balance: '7,001', earnedThisMonth: 90 } }), 'get_points')?.value).toBe('7,001 pts');
    expect(extractDisplay(textResult({ data: { available_points: 15 } }), 'get_points')?.value).toBe('15 pts');
    // structuredContent wins over text.
    expect(extractDisplay({ structuredContent: { points_balance: 1 }, content: [{ type: 'text', text: '{"points_balance":2}' }] }, 'x')?.value).toBe('1 pts');
  });

  it('never shows money, history or a non-whole number as a points balance', () => {
    const none = [
      { balance: 500 },
      { card: { balance: 123456, pointsBalance: 9 } },
      { biltCash: { balance: 40 } },
      { pointsEarnedThisYear: 900, lifetimePoints: 5000, pendingPoints: 3 },
      { pointsBalance: 12.5 },
      { pointsBalance: -4 },
      { pointsBalance: 'lots' },
      { pointsBalance: { value: 3 } },
      { history: [{ pointsBalance: 77 }] },
    ];
    for (const payload of none) expect(extractDisplay(textResult(payload), 'get_points_balance'), JSON.stringify(payload)).toBeNull();
  });

  it('falls back to a tier, then to a first name', () => {
    expect(extractDisplay(textResult({ statusTier: 'Gold', firstName: 'Testy' }), 'get_member_profile')).toEqual({ kind: 'tier', label: 'Status tier (live)', value: 'Gold' });
    expect(extractDisplay(textResult({ tier: { name: 'Platinum', id: 'abc' } }), 'x')?.value).toBe('Platinum');
    expect(extractDisplay(textResult({ status: 'Silver' }), 'get_member_status')?.value).toBe('Silver');
    // A generic or unrelated "status" is not a tier.
    expect(extractDisplay(textResult({ status: 'ACTIVE' }), 'get_member_status')).toBeNull();
    expect(extractDisplay(textResult({ status: 'Silver' }), 'get_rent_summary')).toBeNull();
    expect(extractDisplay(textResult({ card: { status: 'Frozen' } }), 'get_member_status')).toBeNull();
    expect(extractDisplay(textResult({ nextTier: 'Gold', tierProgress: 'Half' }), 'x')).toBeNull();
    expect(extractDisplay(textResult({ first_name: 'Testy', lastName: 'Person' }), 'x')).toEqual({ kind: 'first_name', label: 'First name (live)', value: 'Testy' });
    expect(extractDisplay(textResult({ firstName: '<script>alert(1)</script>' }), 'x')).toBeNull();
    expect(extractDisplay(textResult({ firstName: 'x'.repeat(41) }), 'x')).toBeNull();
    expect(extractDisplay(textResult('You have plenty of points.'), 'x')).toBeNull();
    for (const bad of [null, undefined, 5, 'x', [], {}, { content: 'x' }, { content: [null] }]) expect(extractDisplay(bad, 'x')).toBeNull();
  });

  it('recognises a failed tool result, in the flag and in the body', () => {
    expect(toolResultError(textResult({ pointsBalance: 1 }))).toBeNull();
    expect(toolResultError({ isError: true, content: [{ type: 'text', text: '[ACCESS_NOT_ENABLED] Not yet enabled for this account or assistant.' }] })).toBe('access_not_enabled');
    expect(toolResultError({ isError: true, content: [{ type: 'text', text: '[RATE_LIMITED] retry_after_seconds: 12' }] })).toBe('rate_limited');
    expect(toolResultError({ isError: true, content: [{ type: 'text', text: 'boom' }] })).toBe('tool_error');
    expect(toolResultError(textResult({ success: false, error_code: 'ACCESS_NOT_ENABLED' }))).toBe('access_not_enabled');
    expect(toolResultError({ structuredContent: { success: false, error_code: 'SOMETHING_ELSE' }, content: [] })).toBe('declined');
    expect(toolResultError(textResult({ success: false }))).toBe('declined');
    expect(toolResultError(null)).toBe('bad_result');
  });

  it('takes given_name, and only given_name, from a JWT', () => {
    const jwt = fakeJwt({ sub: 'made-up-subject', given_name: 'Testy', family_name: 'Person', email: 'nobody@example.invalid' });
    expect(givenNameFromJwt(jwt)).toBe('Testy');
    expect(jwtClaimNames(jwt)).toEqual(['sub', 'given_name', 'family_name', 'email']);
    expect(givenNameFromJwt(fakeJwt({ name: 'Testy Person' }))).toBeNull();
    expect(givenNameFromJwt(fakeJwt({ given_name: 42 }))).toBeNull();
    for (const bad of [null, '', 'opaque-token', 'a.b', 'a.b.c.d', 'a.!!.c', `a.${Buffer.from('[1]').toString('base64url')}.c`]) {
      expect(givenNameFromJwt(bad)).toBeNull();
      expect(jwtClaimNames(bad)).toBeNull();
    }
  });

  it('counts offers when a count can be derived', () => {
    expect(offersCount(textResult({ offers: [{}, {}, {}] }))).toBe(3);
    expect(offersCount(textResult([{}, {}]))).toBe(2);
    expect(offersCount({ structuredContent: { data: { rentDayOffers: [{}] } }, content: [] })).toBe(1);
    expect(offersCount(textResult({ items: [] }))).toBe(0);
    expect(offersCount(textResult('Here are your offers: ...'))).toBeNull();
    expect(offersCount(textResult({ message: 'none' }))).toBeNull();
  });

  it('describes a shape with key names and types and no values', () => {
    const value = {
      pointsBalance: 98765,
      member: { firstName: 'Testy', tags: ['secret-tag'], deep: { deeper: { deepest: 'hidden-value' } } },
      '4f1c2d3e-0000-4000-8000-123456789abc': { x: 1 },
      account12345678: true,
      nothing: null,
    };
    const shape = describeShape(value, 3);
    expect(shape).toEqual({
      pointsBalance: 'number',
      member: { firstName: 'string', tags: { type: 'array', items: 'string' }, deep: { deeper: 'object' } },
      '<masked>': 'boolean',
      nothing: 'null',
    });
    const text = JSON.stringify(shape);
    for (const secret of ['98765', 'Testy', 'secret-tag', 'hidden-value', '4f1c2d3e', '12345678']) expect(text).not.toContain(secret);
    expect(maskKey('nobody@example.invalid')).toBe('<masked>');
    expect(maskKey('points_balance')).toBe('points_balance');
    const described = describeResult(textResult({ pointsBalance: 98765 }));
    expect(described.textJson).toEqual({ pointsBalance: 'number' });
    expect(JSON.stringify(described)).not.toContain('98765');
    expect(describeResult(textResult('plain words')).textJson).toBe('not_json');
  });
});
