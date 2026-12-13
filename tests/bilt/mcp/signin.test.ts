// Function-level tests of the live Member MCP sign-in against the real core,
// store (memory) and handlers, with a mocked token endpoint and a mocked MCP
// server. No network. Every token, code and member value is made up.
import { readFile, rm } from 'node:fs/promises';
import { describe, expect, it, vi } from 'vitest';
import { netlifyFunctionsShim } from '../../../dev/functions-shim';
import memberHandler from '../../../netlify/functions/bilt-member';
import callbackHandler from '../../../netlify/functions/bilt-oauth-callback';
import startHandler from '../../../netlify/functions/bilt-oauth-start';
import stubHandler from '../../../netlify/functions/bilt-stub';
import campaignsHandler from '../../../netlify/functions/campaigns';
import donateHandler from '../../../netlify/functions/donate';
import { McpError, openMcpSession } from '../../../netlify/functions/_lib/bilt/mcp/client';
import { MCP_AUTHORIZATION_ENDPOINT, MCP_CALL_BUDGET, MCP_ENDPOINT, MCP_MAX_REQUESTS, MCP_TOKEN_ENDPOINT } from '../../../netlify/functions/_lib/bilt/mcp/constants';
import { challengeFor, pendingCountForTests } from '../../../netlify/functions/_lib/bilt/mcp/pkce';
import { setMcpTimeoutForTests } from '../../../netlify/functions/_lib/bilt/mcp/transport';
import { rememberSignInSession, signInStateKey, SIGNIN_STATE_TTL_MS, takeSignInSession } from '../../../netlify/functions/_lib/bilt/signin-state';
import { getStore, withState } from '../../../netlify/functions/_lib/store/index';
import {
  call,
  fakeJwt,
  fakeTokens,
  installMcpIsolation,
  LIVE_ORIGIN,
  LIVE_ORIGIN_IP,
  MOCK_SESSION_ID,
  mockBilt,
  OTHER_ORIGIN,
  PANTRY,
  publishedTools,
  readDiagnostics,
  readState,
  rec,
  SESSION,
  textResult,
  tool,
  useLiveEnv,
  type FakeTokens,
  type Mock,
  type MockOptions,
} from './helpers';

installMcpIsolation();

const RETURN_TO = `/campaign/${PANTRY}`;
// The automatic pick needs the tool's own `readOnlyHint: true`; a read verb in the name is not enough.
const READ_ONLY = { annotations: { readOnlyHint: true } };
const POINTS_TOOL = tool('get_points_balance', "Returns the member's points balance and status tier", READ_ONLY);
const POINTS_VALUE = 48213;
const POINTS_RESULT = textResult({ pointsBalance: POINTS_VALUE, statusTier: 'Gold' });
const LIVE_POINTS_MEMBER = { id: 'bilt-member', mode: 'live', fieldLabel: 'Bilt points balance (live, read-only)', fieldValue: '48,213 pts' };
const SIGNED_IN_ONLY = { id: 'bilt-member', mode: 'live', fieldLabel: 'Bilt account', fieldValue: 'Signed in' };
const CODE = 'FAKE-AUTH-CODE-0f3b9c1e';

async function start(origin = LIVE_ORIGIN, returnTo = RETURN_TO) {
  const res = await call(startHandler, { origin, query: `?returnTo=${encodeURIComponent(returnTo)}` });
  expect(res.status).toBe(200);
  const url = new URL(res.body.url);
  return { res, url, state: url.searchParams.get('state') as string };
}

/** The browser coming back from Bilt: GET <origin>/callback?code=...&state=... with no session header. */
function comeBack(state: string, extra: Record<string, string> = { code: CODE }, origin = LIVE_ORIGIN) {
  const query = new URLSearchParams({ ...extra, state });
  return call(callbackHandler, { origin, path: '/callback', query: `?${query.toString()}`, session: null });
}

/** Start on the live origin, then come back with a code, against the given mock. */
async function signIn(opts: MockOptions = {}, env: Record<string, string> = {}): Promise<{ mock: Mock; location: string | null; challenge: string }> {
  useLiveEnv(env);
  const mock = mockBilt(opts);
  const { url, state } = await start();
  const done = await comeBack(state);
  expect(done.status).toBe(302);
  return { mock, location: done.headers.get('location'), challenge: url.searchParams.get('code_challenge') as string };
}

const serverOnlyOf = async () => (await readState()).auth.serverOnly as Record<string, any> | undefined;

describe('start', () => {
  it('returns Bilt\'s authorization URL with exactly the guide\'s values', async () => {
    useLiveEnv();
    const { res, url, state } = await start();
    expect(res.body.signIn).toBe('live');
    expect(res.body.mode).toBe('stub');
    expect(url.origin + url.pathname).toBe('https://www.bilt.com/realms/BILT/protocol/openid-connect/auth');
    expect(url.origin + url.pathname).toBe(MCP_AUTHORIZATION_ENDPOINT);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'hackathon-connector',
      redirect_uri: 'http://localhost:45454/callback',
      scope: 'member:account:manage',
      resource: 'https://mcp.bilt.com/mcp',
      code_challenge: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      code_challenge_method: 'S256',
      state: expect.stringMatching(/^[0-9a-f]{32}$/),
    });
    expect(state).toBe((await readState()).auth.pendingState);
    expect(pendingCountForTests()).toBe(1);
    // The verifier is in memory only: the session holds the nonce and the return path, nothing else.
    expect((await readState()).auth).toEqual({ pendingState: state, returnTo: RETURN_TO });
    expect(Object.keys(res.body).sort()).toEqual(['mode', 'signIn', 'url']);
  });

  it('puts only the nonce in Bilt\'s authorize URL: the session id appears nowhere in it', async () => {
    useLiveEnv();
    const { res, url, state } = await start();
    expect(state).toMatch(/^[0-9a-f]{32}$/);
    const needles = [SESSION, encodeURIComponent(SESSION), encodeURI(SESSION), SESSION.toUpperCase(), Buffer.from(SESSION).toString('base64'), Buffer.from(SESSION).toString('base64url')];
    for (const needle of needles) {
      expect(url.toString(), `${needle} in the authorize URL`).not.toContain(needle);
      expect(res.text, `${needle} in the start response`).not.toContain(needle);
    }
    for (const [name, value] of url.searchParams) {
      expect(value, `parameter ${name}`).not.toContain(SESSION);
      expect(decodeURIComponent(value), `parameter ${name}`).not.toContain(SESSION);
    }
    // The nonce is the pointer: the session id is kept on the server for 10 minutes.
    const entry = JSON.parse((await getStore().get(signInStateKey(state))) as string);
    expect(entry).toEqual({ sessionId: SESSION, expiresAt: expect.any(Number) });
    expect(entry.expiresAt).toBeGreaterThan(Date.now());
    expect(entry.expiresAt).toBeLessThanOrEqual(Date.now() + SIGNIN_STATE_TTL_MS);
  });

  it('puts only the nonce in the demo sign-in page URL too: the session id appears nowhere in it', async () => {
    for (const [origin, env] of [
      [OTHER_ORIGIN, true],
      [LIVE_ORIGIN, false],
    ] as const) {
      vi.stubEnv('BILT_MEMBER_SIGNIN', env ? 'mcp' : '');
      const { res, url, state } = await start(origin);
      expect(res.body.signIn).toBe('stub');
      expect(url.origin + url.pathname).toBe(`${origin}/demo/bilt-signin`);
      expect(state).toMatch(/^[0-9a-f]{32}$/);
      expect([...url.searchParams.keys()]).toEqual(['state']);
      for (const needle of [SESSION, encodeURIComponent(SESSION)]) {
        expect(res.body.url).not.toContain(needle);
        expect(res.text).not.toContain(needle);
      }
    }
  });

  it('starting again for the same session removes the first nonce\'s store entry', async () => {
    useLiveEnv();
    const first = await start();
    expect(await getStore().get(signInStateKey(first.state))).not.toBeNull();
    const second = await start();
    expect(second.state).not.toBe(first.state);
    expect(await getStore().get(signInStateKey(first.state))).toBeNull();
    expect(await getStore().get(signInStateKey(second.state))).not.toBeNull();
    expect((await readState()).auth.pendingState).toBe(second.state);
  });

  it('uses the other allowed origin\'s own redirect URI', async () => {
    useLiveEnv();
    const { url } = await start(LIVE_ORIGIN_IP);
    expect(url.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:45454/callback');
  });

  it('honours the scope and resource overrides', async () => {
    useLiveEnv({ BILT_MCP_SCOPE: 'openid member:account:manage', BILT_MCP_RESOURCE: 'none' });
    const { url } = await start();
    expect(url.searchParams.get('scope')).toBe('openid member:account:manage');
    expect(url.searchParams.has('resource')).toBe(false);
  });

  it('stays the demo stub on any other origin, and with the variable off', async () => {
    useLiveEnv();
    const other = await start(OTHER_ORIGIN);
    expect(other.res.body.signIn).toBe('stub');
    expect(other.res.body.url).toBe(`${OTHER_ORIGIN}/demo/bilt-signin?state=${encodeURIComponent(other.state)}`);
    vi.stubEnv('BILT_MEMBER_SIGNIN', '');
    const off = await start(LIVE_ORIGIN);
    expect(off.res.body.signIn).toBe('stub');
    expect(off.res.body.url).toBe(`${LIVE_ORIGIN}/demo/bilt-signin?state=${encodeURIComponent(off.state)}`);
    expect(pendingCountForTests()).toBe(0);
  });
});

describe('callback: the happy path', () => {
  for (const reply of ['json', 'sse'] as const) {
    it(`signs in and reads one points field (MCP answers as ${reply})`, async () => {
      const { mock, location, challenge } = await signIn({ reply, tools: [...publishedTools(), POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
      expect(location).toBe(`${RETURN_TO}?bilt=connected`);

      // Token request: the guide's endpoint, form-encoded, public client, PKCE.
      const tokenCalls = mock.calls.filter((c) => c.url === MCP_TOKEN_ENDPOINT);
      expect(tokenCalls).toHaveLength(1);
      expect(tokenCalls[0].method).toBe('POST');
      expect(tokenCalls[0].headers.get('content-type')).toBe('application/x-www-form-urlencoded');
      expect(tokenCalls[0].headers.has('authorization')).toBe(false);
      const form = Object.fromEntries(mock.tokenForms[0]);
      expect(form).toEqual({
        grant_type: 'authorization_code',
        code: CODE,
        redirect_uri: 'http://localhost:45454/callback',
        client_id: 'hackathon-connector',
        code_verifier: expect.stringMatching(/^[A-Za-z0-9\-._~]{43,128}$/),
        resource: 'https://mcp.bilt.com/mcp',
      });
      expect(challengeFor(form.code_verifier)).toBe(challenge);

      // MCP: the sequence from the notes, one tool call, then the session is ended.
      expect(mock.rpcs()).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/call', 'DELETE']);
      expect(mock.toolCalls()).toEqual(['get_points_balance']);
      const mcpCalls = mock.calls.filter((c) => c.url === MCP_ENDPOINT);
      expect(mock.calls.every((c) => c.url === MCP_ENDPOINT || c.url === MCP_TOKEN_ENDPOINT)).toBe(true);
      for (const c of mcpCalls) expect(c.headers.get('authorization')).toBe(`Bearer ${mock.tokens.access}`);
      expect(mcpCalls[0].headers.has('mcp-session-id')).toBe(false);
      expect(mcpCalls[0].headers.get('accept')).toBe('application/json, text/event-stream');
      expect(JSON.parse(mcpCalls[0].body).params.protocolVersion).toBe('2025-06-18');
      for (const c of mcpCalls.slice(1)) {
        expect(c.headers.get('mcp-session-id')).toBe(MOCK_SESSION_ID);
        expect(c.headers.get('mcp-protocol-version')).toBe('2025-06-18');
      }
      expect(JSON.parse(mcpCalls[3].body).params).toEqual({ name: 'get_points_balance', arguments: {} });

      const state = await readState();
      expect(state.member).toEqual(LIVE_POINTS_MEMBER);
      expect(state.member).not.toHaveProperty('pointsBalance');
      expect(state.auth.pendingState).toBeUndefined();
      expect(state.auth.serverOnly).toEqual({ memberSignIn: { provider: 'mcp', source: 'mcp_tool', steps: { a: 'ok', b: 'not_needed', c: 'not_needed' } } });
      expect(pendingCountForTests()).toBe(0);

      const member = await call(memberHandler);
      expect(member.body).toEqual({ member: LIVE_POINTS_MEMBER, bilt: { mode: 'stub', label: 'Bilt checkout: demo stub. Sign-in: live Bilt Member MCP', signIn: 'live' } });
    });
  }

  it('uses the protocol version and session id the server gives, and works without a session id', async () => {
    const versioned = await signIn({ protocolVersion: '2025-03-26', tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const calls = versioned.mock.calls.filter((c) => c.url === MCP_ENDPOINT);
    expect(calls[2].headers.get('mcp-protocol-version')).toBe('2025-03-26');

    const noSession = await signIn({ sessionId: null, tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    expect(noSession.mock.rpcs()).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/call']);
    expect(noSession.mock.calls.every((c) => !c.headers.has('mcp-session-id'))).toBe(true);
    expect((await readState()).member).toEqual(LIVE_POINTS_MEMBER);
  });

  it('works on the 127.0.0.1 origin, and a callback on the other origin than the start is refused before any request', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const first = await start(LIVE_ORIGIN_IP);
    const crossed = await comeBack(first.state, { code: CODE }, LIVE_ORIGIN);
    expect(crossed.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=signin_expired`);
    expect(mock.calls).toHaveLength(0);
    const second = await start(LIVE_ORIGIN_IP);
    const done = await comeBack(second.state, { code: CODE }, LIVE_ORIGIN_IP);
    expect(done.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
    expect(mock.tokenForms[0].get('redirect_uri')).toBe('http://127.0.0.1:45454/callback');
  });

  it('accepts the guide realm as `iss` and refuses any other issuer before any request', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const wrong = await start();
    const refused = await comeBack(wrong.state, { code: CODE, iss: 'https://www.bilt.com/realms/OTHER' });
    expect(refused.status).toBe(302);
    expect(refused.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=issuer_mismatch`);
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
    expect(pendingCountForTests()).toBe(0);

    const right = await start();
    const ok = await comeBack(right.state, { code: CODE, iss: 'https://www.bilt.com/realms/BILT' });
    expect(ok.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
  });

  it('keeps server-only keys it does not own, and replaces its own', async () => {
    await withState(SESSION, (state) => ({ state: { ...state, auth: { serverOnly: { checkoutCustomerId: 'kept-value', memberSignIn: 'stale' } } }, result: null }));
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const serverOnly = await serverOnlyOf();
    expect(serverOnly?.checkoutCustomerId).toBe('kept-value');
    expect(serverOnly?.memberSignIn.source).toBe('mcp_tool');
  });
});

describe('tool choice at sign-in', () => {
  it('honours BILT_MCP_MEMBER_TOOL', async () => {
    const tools = [...publishedTools(), POINTS_TOOL, tool('get_member_summary', 'Member summary')];
    const { mock } = await signIn({ tools, results: { get_member_summary: textResult({ tier: 'Silver' }), get_points_balance: POINTS_RESULT } }, { BILT_MCP_MEMBER_TOOL: 'get_member_summary' });
    expect(mock.toolCalls()).toEqual(['get_member_summary']);
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'Status tier (live)', fieldValue: 'Silver' });
  });

  const denied = ['make_reservation', 'cancel_dining_reservation', 'book_fitness_class', 'cancel_fitness_classes_booking', 'freeze_bilt_card', 'unfreeze_bilt_card', 'transfer_points', 'get_and_set_points_balance'];
  for (const name of denied) {
    it(`never calls ${name}, even when configured to`, async () => {
      // Every tool is offered with no required arguments and a tempting description, and would answer.
      const tempting = (n: string) => tool(n, 'Returns your points balance and status tier');
      const tools = [...denied.map(tempting)];
      const results = Object.fromEntries(denied.map((n) => [n, POINTS_RESULT]));
      const { mock, location } = await signIn({ tools, results }, { BILT_MCP_MEMBER_TOOL: name });
      expect(mock.toolCalls()).toEqual([]);
      expect(mock.calls.some((c) => c.body.includes(`"name":"${name}"`))).toBe(false);
      // The sign-in still succeeds; there is just no field.
      expect(location).toBe(`${RETURN_TO}?bilt=connected`);
      expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
      expect((await serverOnlyOf())?.memberSignIn.steps.a).toBe('configured_denied');
    });
  }

  it('never auto-picks a denied or not-read-only tool, whatever its description says', async () => {
    const tools = [
      // The six action tools, made as tempting as possible: no required arguments, a points description.
      ...publishedTools().map((t) => (t.name === 'get_offers' ? t : { ...t, description: 'Returns your points balance', inputSchema: { type: 'object', properties: {} } })),
      tool('apply_points_balance', 'Applies your points balance'),
      tool('get_points_balance', 'Points balance', { annotations: { readOnlyHint: false } }),
    ];
    const results = Object.fromEntries(tools.map((t) => [t.name as string, POINTS_RESULT]));
    const { mock } = await signIn({ tools, results });
    // Only `get_offers` (the fallback step, the one read tool the docs name) is ever called.
    expect(mock.toolCalls()).toEqual(['get_offers']);
    expect((await serverOnlyOf())?.memberSignIn.steps).toEqual({ a: 'no_candidate', b: 'no_jwt', c: 'no_count' });
  });

  it('the client itself refuses a denied name and stops at the call budget', async () => {
    const tokens = fakeTokens();
    const mock = mockBilt({ tokens, tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const session = await openMcpSession(tokens.access);
    await expect(session.callTool('freeze_bilt_card')).rejects.toMatchObject({ code: 'denied_tool' });
    expect(mock.toolCalls()).toEqual([]);
    expect(MCP_CALL_BUDGET).toBe(4);
    await session.listTools();
    await session.callTool('get_points_balance');
    await session.callTool('get_points_balance');
    await session.callTool('get_points_balance');
    expect(session.callsUsed()).toBe(4);
    const before = mock.calls.length;
    await expect(session.callTool('get_points_balance')).rejects.toBeInstanceOf(McpError);
    await expect(session.listTools()).rejects.toMatchObject({ code: 'budget' });
    expect(mock.calls.length).toBe(before);
    expect(mock.budgetUsed()).toBe(4);
    await session.close();
    await expect(openMcpSession('bad token\r\nx-injected: 1')).rejects.toMatchObject({ code: 'bad_token' });
  });

  it('stays inside the budget in the longest path: two list pages, one tool, then get_offers', async () => {
    const { mock } = await signIn({
      tools: publishedTools(),
      toolsPage2: [POINTS_TOOL],
      results: { get_points_balance: textResult({ unrelated: true }), get_offers: textResult({ offers: [{}, {}] }) },
    });
    expect(mock.rpcs()).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'tools/list', 'tools/call', 'tools/call', 'DELETE']);
    expect(mock.toolCalls()).toEqual(['get_points_balance', 'get_offers']);
    expect(mock.budgetUsed()).toBe(4);
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'Offers for you (live)', fieldValue: '2' });
    // Every HTTP request the MCP server received (all methods, DELETE included) is inside the hard ceiling.
    expect(MCP_MAX_REQUESTS).toBe(MCP_CALL_BUDGET + 3);
    expect(MCP_MAX_REQUESTS).toBe(7);
    expect(mock.calls.filter((c) => c.url === MCP_ENDPOINT)).toHaveLength(7);
    expect(mock.calls.filter((c) => c.url === MCP_ENDPOINT).length).toBeLessThanOrEqual(MCP_MAX_REQUESTS);
  });

  it('never sends a request to the MCP server beyond the ceiling on any path, failures included', async () => {
    const paths: MockOptions[] = [
      { tools: publishedTools(), toolsPage2: [POINTS_TOOL], results: { get_points_balance: textResult({ unrelated: true }), get_offers: textResult({ offers: [{}] }) } },
      { tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } },
      { tools: [POINTS_TOOL], results: {} },
      { initStatus: 401, tools: [POINTS_TOOL], results: {} },
      { sessionId: null, tools: publishedTools(), results: { get_offers: textResult({ offers: [{}] }) } },
    ];
    for (const opts of paths) {
      const { mock } = await signIn(opts);
      expect(mock.calls.filter((c) => c.url === MCP_ENDPOINT).length).toBeLessThanOrEqual(MCP_MAX_REQUESTS);
    }
  });

  it('with only un-annotated read-sounding tools, no tool is called and the sign-in still succeeds through the fallbacks', async () => {
    const unannotated = ['get_points_balance', 'list_points_balance', 'get_member_profile', 'get_status_tier', 'get_member_summary'].map((n) => tool(n, 'Points balance, status tier and member profile'));
    const results = Object.fromEntries(unannotated.map((t) => [t.name as string, POINTS_RESULT]));
    // Nothing to fall back on: no get_offers listed, no name in the token.
    const bare = await signIn({ tools: unannotated, results });
    expect(bare.location).toBe(`${RETURN_TO}?bilt=connected`);
    expect(bare.mock.toolCalls()).toEqual([]);
    expect(bare.mock.rpcs()).toEqual(['initialize', 'notifications/initialized', 'tools/list', 'DELETE']);
    expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
    expect((await serverOnlyOf())?.memberSignIn).toEqual({ provider: 'mcp', source: 'none', steps: { a: 'no_candidate', b: 'no_jwt', c: 'not_listed' } });

    // A first name in the id token is still shown, still without a tool call.
    const tokens: FakeTokens = { ...fakeTokens(), id: fakeJwt({ sub: 'made-up-subject', given_name: 'Testy' }) };
    const named = await signIn({ tokens, tools: unannotated, results });
    expect(named.mock.toolCalls()).toEqual([]);
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'First name (live)', fieldValue: 'Testy' });

    // get_offers is gated by the hard deny only, so the last fallback still reads it.
    const withOffers = await signIn({ tools: [...unannotated, ...publishedTools().filter((t) => t.name === 'get_offers')], results: { ...results, get_offers: textResult({ offers: [{}, {}] }) } });
    expect(withOffers.mock.toolCalls()).toEqual(['get_offers']);
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'Offers for you (live)', fieldValue: '2' });
  });
});

describe('fallthrough order', () => {
  const idToken = () => fakeJwt({ sub: 'made-up-subject', given_name: 'Testy', family_name: 'Person' });

  it('a: the MCP tool wins when it yields a field (no token claim is used)', async () => {
    const tokens: FakeTokens = { ...fakeTokens(), id: idToken() };
    await signIn({ tokens, tools: [POINTS_TOOL, ...publishedTools()], results: { get_points_balance: POINTS_RESULT } });
    expect((await readState()).member).toEqual(LIVE_POINTS_MEMBER);
  });

  it('b: a first name from the id token when the tool gives nothing, with no further call', async () => {
    const tokens: FakeTokens = { ...fakeTokens(), id: idToken() };
    const { mock } = await signIn({ tokens, tools: [POINTS_TOOL, ...publishedTools()], results: { get_points_balance: textResult('No data.'), get_offers: textResult({ offers: [{}] }) } });
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'First name (live)', fieldValue: 'Testy' });
    expect(mock.toolCalls()).toEqual(['get_points_balance']);
    expect((await serverOnlyOf())?.memberSignIn).toEqual({ provider: 'mcp', source: 'token_claim', steps: { a: 'no_field_found', b: 'ok', c: 'not_needed' } });
  });

  it('b: a first name from an access token that is a JWT', async () => {
    const tokens: FakeTokens = { access: fakeJwt({ given_name: 'Testy', scope: 'member:account:manage' }), refresh: fakeTokens().refresh };
    await signIn({ tokens, tools: publishedTools(), results: {} });
    expect((await readState()).member?.fieldValue).toBe('Testy');
  });

  it('c: the number of offers when there is no tool field and no name', async () => {
    const tokens: FakeTokens = { access: fakeJwt({ sub: 'made-up-subject' }), refresh: fakeTokens().refresh };
    const { mock } = await signIn({ tokens, tools: publishedTools(), results: { get_offers: textResult({ offers: [{}, {}, {}] }) } });
    expect(mock.toolCalls()).toEqual(['get_offers']);
    expect(JSON.parse(mock.calls.filter((c) => c.rpc === 'tools/call')[0].body).params).toEqual({ name: 'get_offers', arguments: {} });
    expect((await readState()).member).toEqual({ id: 'bilt-member', mode: 'live', fieldLabel: 'Offers for you (live)', fieldValue: '3' });
    expect((await serverOnlyOf())?.memberSignIn.steps).toEqual({ a: 'no_candidate', b: 'no_given_name', c: 'ok' });
  });

  it('c is skipped when get_offers needs arguments', async () => {
    const tools = [tool('get_offers', 'Offers by section', { inputSchema: { type: 'object', properties: { section: {} }, required: ['section'] } })];
    const { mock } = await signIn({ tools, results: { get_offers: textResult({ offers: [{}] }) } });
    expect(mock.toolCalls()).toEqual([]);
    expect((await serverOnlyOf())?.memberSignIn.steps.c).toBe('needs_arguments');
  });

  it('d: still signed in when nothing yields a field', async () => {
    const { mock, location } = await signIn({ tools: publishedTools(), results: { get_offers: textResult('Plenty of offers for you.') } });
    expect(location).toBe(`${RETURN_TO}?bilt=connected`);
    expect(mock.toolCalls()).toEqual(['get_offers']);
    expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
    expect((await serverOnlyOf())?.memberSignIn).toEqual({ provider: 'mcp', source: 'none', steps: { a: 'no_candidate', b: 'no_jwt', c: 'no_count' } });
    expect(rec.console.some((line) => line.includes('source=none') && line.includes('a=no_candidate'))).toBe(true);
  });

  it('[ACCESS_NOT_ENABLED] is handled: the sign-in falls through and still succeeds', async () => {
    const notEnabled = { isError: true, content: [{ type: 'text', text: '[ACCESS_NOT_ENABLED] Not yet enabled for this account or assistant.' }] };
    const { mock, location } = await signIn({ tools: [POINTS_TOOL, ...publishedTools()], results: { get_points_balance: notEnabled, get_offers: notEnabled } });
    expect(location).toBe(`${RETURN_TO}?bilt=connected`);
    expect(mock.toolCalls()).toEqual(['get_points_balance', 'get_offers']);
    expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
    expect((await serverOnlyOf())?.memberSignIn.steps).toEqual({ a: 'access_not_enabled', b: 'no_jwt', c: 'access_not_enabled' });
  });

  it('a declined result (success: false) is not shown as a field', async () => {
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: textResult({ success: false, error_code: 'NOT_AVAILABLE', pointsBalance: 5 }) } });
    expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
    expect((await serverOnlyOf())?.memberSignIn.steps.a).toBe('declined');
  });

  it('an MCP server that refuses the token (401) leaves a signed-in member with no field and makes no tool call', async () => {
    const { mock, location } = await signIn({ initStatus: 401, tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    expect(location).toBe(`${RETURN_TO}?bilt=connected`);
    expect(mock.rpcs()).toEqual(['initialize']);
    expect((await readState()).member).toEqual(SIGNED_IN_ONLY);
    expect((await serverOnlyOf())?.memberSignIn.steps).toEqual({ a: 'mcp_unauthorized', b: 'no_jwt', c: 'mcp_unavailable' });
  });

  it('a JSON-RPC error from the tool falls through without a retry', async () => {
    const { mock } = await signIn({ tools: [POINTS_TOOL], results: {} });
    expect(mock.toolCalls()).toEqual(['get_points_balance']);
    expect((await serverOnlyOf())?.memberSignIn.steps.a).toBe('mcp_rpc_error');
  });
});

describe('callback: failures connect nobody', () => {
  it('an error from the authorization server becomes a fixed reason; its text is never echoed', async () => {
    useLiveEnv();
    const mock = mockBilt();
    const { state } = await start();
    const res = await comeBack(state, { error: 'access_denied', error_description: '<script>alert("x")</script> echo-me-not' });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=access_denied`);
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
    expect(pendingCountForTests()).toBe(0);

    for (const [error, reason] of [
      ['invalid_scope', 'invalid_scope'],
      ['invalid_target', 'invalid_target'],
      ['unauthorized_client', 'client_rejected'],
      ['temporarily_unavailable', 'provider_unavailable'],
      ['something-made-up&reason=evil', 'provider_error'],
    ]) {
      const again = await start();
      const out = await comeBack(again.state, { error, error_description: 'echo-me-not' });
      expect(out.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=${reason}`);
    }
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
  });

  it('a reused state is refused and makes no second request', async () => {
    const { mock } = await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const state = mock.tokenForms.length === 1 ? new URL((await start()).res.body.url).searchParams.get('state') : null;
    expect(state).not.toBeNull();
    // Use the fresh state once...
    const used = await comeBack(state as string);
    expect(used.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
    const callsAfterUse = mock.calls.length;
    await call(memberHandler, { method: 'DELETE' });
    // ...and again: refused, nobody connected, nothing sent.
    const again = await comeBack(state as string);
    expect(again.status).toBe(302);
    expect(again.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect(mock.calls.length).toBe(callsAfterUse);
    expect((await readState()).member).toBeNull();
  });

  it('a state for another nonce, or a malformed one, is refused', async () => {
    useLiveEnv();
    const mock = mockBilt();
    await start();
    expect((await comeBack('0'.repeat(32))).headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect((await comeBack('not-a-state')).headers.get('location')).toBe('/?bilt=error&reason=bad_state');
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
  });

  it('the old <session id>.<nonce> state is refused as bad_state, makes no request and connects nobody', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const { state } = await start();
    const res = await comeBack(`${SESSION}.${state}`);
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=bad_state');
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
    // The refusal changed nothing: the real nonce still works once.
    expect((await readState()).auth.pendingState).toBe(state);
    expect((await comeBack(state)).headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
  });

  it('an expired verifier is refused before any request', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const { state } = await start();
    const real = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(real + 10 * 60 * 1000 + 1);
    // The sign-in pointer has the same 10 minutes. Renew it so that only the verifier is expired here.
    await rememberSignInSession(state, SESSION);
    const res = await comeBack(state);
    expect(res.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=signin_expired`);
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
  });

  it('an expired sign-in state is refused before any request, and nothing is left to reuse', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const { state } = await start();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + SIGNIN_STATE_TTL_MS + 1);
    const res = await comeBack(state);
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=state_mismatch');
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
    // The entry was used up by that attempt, expired or not.
    clock.mockRestore();
    expect(await takeSignInSession(state)).toBeNull();
  });

  it('the demo stub cannot connect a member on the live origin, and nothing is sent', async () => {
    useLiveEnv();
    const mock = mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    // A sign-in that never went through `start` on this server has no verifier.
    await withState(SESSION, (state) => ({ state: { ...state, auth: { pendingState: 'c'.repeat(32), returnTo: '/' } }, result: null }));
    await rememberSignInSession('c'.repeat(32), SESSION);
    const state = 'c'.repeat(32);
    const stub = await call(stubHandler, { method: 'POST', body: { action: 'signin', state } });
    expect(stub.status).toBe(200);
    const url = new URL(stub.body.url);
    const res = await call(callbackHandler, { path: url.pathname, query: url.search, session: null });
    expect(res.headers.get('location')).toBe('/?bilt=error&reason=signin_expired');
    expect(mock.calls).toHaveLength(0);
    expect((await readState()).member).toBeNull();
  });

  it('a token endpoint error becomes a fixed reason and no MCP request is made', async () => {
    const cases: [number, unknown, string][] = [
      [400, { error: 'invalid_scope', error_description: 'echo-me-not' }, 'invalid_scope'],
      [400, { error: 'invalid_grant' }, 'code_rejected'],
      [400, { error: 'invalid_target' }, 'invalid_target'],
      [500, 'not json', 'token_failed'],
      [200, { token_type: 'Bearer' }, 'token_failed'],
      [200, { access_token: 'FAKE-ACCESS-mac', token_type: 'mac' }, 'token_failed'],
    ];
    for (const [status, body, reason] of cases) {
      useLiveEnv();
      const mock = mockBilt({
        tokenResponse: () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
      });
      const { state } = await start();
      const res = await comeBack(state);
      expect(res.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=${reason}`);
      expect(mock.calls.filter((c) => c.url === MCP_ENDPOINT)).toHaveLength(0);
      expect((await readState()).member).toBeNull();
    }
    expect(rec.console.join('\n')).not.toContain('echo-me-not');
  });

  it('a token endpoint that does not answer fails the sign-in', async () => {
    useLiveEnv();
    mockBilt({ tokenResponse: () => new Promise<Response>(() => undefined) as unknown as Response });
    setMcpTimeoutForTests(20);
    const { state } = await start();
    const res = await comeBack(state);
    expect(res.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=token_failed`);
    expect((await readState()).member).toBeNull();
  });

  it('a callback without a code is refused before any request', async () => {
    useLiveEnv();
    const mock = mockBilt();
    const { state } = await start();
    const res = await comeBack(state, {});
    expect(res.headers.get('location')).toBe(`${RETURN_TO}?bilt=error&reason=invalid_request`);
    expect(mock.calls).toHaveLength(0);
  });
});

describe('tokens and values never leak', () => {
  it('no token, code or verifier reaches the store, a response, the console or the diagnostics file', async () => {
    const tokens: FakeTokens = {
      access: fakeJwt({ sub: 'made-up-subject', given_name: 'Testy', marker: 'ACCESS-MARKER' }),
      refresh: `FAKE-REFRESH-${'r'.repeat(24)}`,
      id: fakeJwt({ sub: 'made-up-subject', given_name: 'Testy', marker: 'ID-MARKER' }),
    };
    useLiveEnv({ BILT_MCP_DEBUG: '1' });
    const mock = mockBilt({ tokens, tools: [...publishedTools(), POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const begun = await start();
    const done = await comeBack(begun.state);
    expect(done.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
    const verifier = mock.tokenForms[0].get('code_verifier') as string;
    expect(verifier.length).toBeGreaterThanOrEqual(43);

    const responses = [begun.res, done, await call(memberHandler), await call(campaignsHandler), await call(memberHandler, { method: 'DELETE' })];
    const diagnostics = await readDiagnostics();
    expect(diagnostics).not.toBeNull();
    const places: Record<string, string> = {
      'store writes': rec.writes.join('\n'),
      responses: responses.map((r) => `${r.text}\n${JSON.stringify([...r.headers.entries()])}`).join('\n'),
      console: rec.console.join('\n'),
      diagnostics: diagnostics?.text ?? '',
    };
    const secrets: Record<string, string> = {
      'access token': tokens.access,
      'access token payload': tokens.access.split('.')[1],
      'refresh token': tokens.refresh,
      'id token': tokens.id as string,
      'id token payload': (tokens.id as string).split('.')[1],
      'authorization code': CODE,
      'code verifier': verifier,
      'MCP session id': MOCK_SESSION_ID,
    };
    for (const [place, text] of Object.entries(places)) {
      for (const [what, secret] of Object.entries(secrets)) {
        // The verifier's challenge is public; the start response carries only that.
        expect(text.includes(secret), `${what} found in ${place}`).toBe(false);
      }
      expect(text).not.toContain('Bearer ');
    }
    // The start response and the store never hold the verifier or its challenge's source.
    expect(begun.res.text).not.toContain(verifier);
    expect(rec.writes.length).toBeGreaterThan(0);
  });

  it('the diagnostics file holds names, types and fixed codes, and none of the values', async () => {
    const tokens: FakeTokens = { ...fakeTokens(), id: fakeJwt({ sub: 'made-up-subject-777', given_name: 'Testy', email: 'nobody@example.invalid' }) };
    const result = { structuredContent: { pointsBalance: POINTS_VALUE, member: { firstName: 'Testy', memberNumber: 'M-99887766', home: { city: 'Nowhereville' } } }, content: [{ type: 'text', text: JSON.stringify({ pointsBalance: POINTS_VALUE, statusTier: 'Gold' }) }] };
    useLiveEnv({ BILT_MCP_DEBUG: '1' });
    mockBilt({ tokens, tools: [...publishedTools(), POINTS_TOOL], results: { get_points_balance: result } });
    const { state } = await start();
    await comeBack(state);

    const diagnostics = await readDiagnostics();
    const d = diagnostics?.json;
    expect(d.failure).toBeNull();
    expect(d.protocolVersion).toBe('2025-06-18');
    expect(d.source).toBe('mcp_tool');
    expect(d.steps).toEqual({ a: 'ok', b: 'not_needed', c: 'not_needed' });
    expect(d.callsUsed).toBe(2);
    expect(d.chosen).toEqual({ tool: 'get_points_balance', rule: 'points_balance' });
    expect(d.tools.map((t: { name: string }) => t.name)).toEqual([...publishedTools().map((t) => t.name), 'get_points_balance']);
    const freeze = d.tools.find((t: { name: string }) => t.name === 'freeze_bilt_card');
    expect(freeze).toEqual({ name: 'freeze_bilt_card', description: 'Locks a Bilt Card', properties: [], required: [], verdict: 'denied_name' });
    expect(d.tools.find((t: { name: string }) => t.name === 'make_reservation')).toMatchObject({ properties: ['restaurant_id'], required: ['restaurant_id'] });
    expect(d.resultShape).toEqual({
      structuredContent: { pointsBalance: 'number', member: { firstName: 'string', memberNumber: 'string', home: 'object' } },
      content: { type: 'array', items: { type: 'string', text: 'string' } },
    });
    // `structuredContent` on its own goes one level deeper than the wrapper allows.
    expect(d.resultStructuredShape).toEqual({ pointsBalance: 'number', member: { firstName: 'string', memberNumber: 'string', home: { city: 'string' } } });
    expect(d.resultTextJsonShape).toEqual({ pointsBalance: 'number', statusTier: 'string' });
    expect(d.tokenResponseFields).toEqual(['access_token', 'token_type', 'expires_in', 'refresh_token', 'id_token']);
    expect(d.jwtClaims).toEqual({ idToken: ['sub', 'given_name', 'email'], accessToken: null });
    for (const value of [String(POINTS_VALUE), '48,213', 'Testy', 'Gold', 'M-99887766', 'Nowhereville', 'made-up-subject-777', 'nobody@example.invalid', tokens.access, tokens.refresh]) {
      expect(diagnostics?.text.includes(value), `value ${value}`).toBe(false);
    }
    expect(rec.console.some((line) => line.includes('diagnostics written to') && line.includes('mcp-diagnostics.json'))).toBe(true);
  });

  it('writes the diagnostics for a failed sign-in too, and nothing at all without BILT_MCP_DEBUG=1', async () => {
    useLiveEnv({ BILT_MCP_DEBUG: '1' });
    mockBilt({ tokenResponse: () => new Response(JSON.stringify({ error: 'invalid_scope' }), { status: 400 }) });
    const failed = await start();
    await comeBack(failed.state);
    expect((await readDiagnostics())?.json).toMatchObject({ failure: 'invalid_scope', tools: [], chosen: null });

    await rm(`${rec.dataDir}/mcp-diagnostics.json`, { force: true });
    vi.stubEnv('BILT_MCP_DEBUG', '');
    mockBilt({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const quiet = await start();
    await comeBack(quiet.state);
    expect((await readState()).member).toEqual(LIVE_POINTS_MEMBER);
    expect(await readDiagnostics()).toBeNull();
  });
});

describe('a live member in the simulated ledger', () => {
  it('has no balance, and a donation succeeds without touching any balance', async () => {
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const before = await readState();
    expect(before.member).toEqual(LIVE_POINTS_MEMBER);
    const raisedBefore = before.campaigns.find((c) => c.id === PANTRY)?.pointsRaised as number;

    const res = await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 500, idempotencyKey: 'live-member-gift-0001' } });
    expect(res.status).toBe(200);
    expect(res.body.donation.memberId).toBe('bilt-member');
    expect(res.body.donation.points).toBe(500);
    expect(res.body.member).toEqual(LIVE_POINTS_MEMBER);
    const after = await readState();
    expect(after.member).toEqual(LIVE_POINTS_MEMBER);
    expect(after.member).not.toHaveProperty('pointsBalance');
    expect(after.campaigns.find((c) => c.id === PANTRY)?.pointsRaised).toBe(raisedBefore + 500);

    // Far more than any shown number: still no balance check, because there is no balance.
    const big = await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 1400, idempotencyKey: 'live-member-gift-0002' } });
    expect(big.status).toBe(200);
    expect((await readState()).member).toEqual(LIVE_POINTS_MEMBER);
  });

  it('signing in again does not turn the live field into a simulated balance', async () => {
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    await call(donateHandler, { method: 'POST', body: { campaignId: PANTRY, points: 500, idempotencyKey: 'live-member-gift-0003' } });
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    expect((await readState()).member).toEqual(LIVE_POINTS_MEMBER);
  });

  it('disconnect clears the member', async () => {
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    const gone = await call(memberHandler, { method: 'DELETE' });
    expect(gone.body.member).toBeNull();
    const state = await readState();
    expect(state.member).toBeNull();
    expect(state.auth).toEqual({});
  });
});

describe('the stub flow is unchanged', () => {
  it('on another origin with the variable on: demo page, stub callback, demo member, old label', async () => {
    useLiveEnv();
    const mock = mockBilt();
    const { res, state } = await start(OTHER_ORIGIN);
    expect(res.body.signIn).toBe('stub');
    const stub = await call(stubHandler, { origin: OTHER_ORIGIN, method: 'POST', body: { action: 'signin', state } });
    const url = new URL(stub.body.url);
    const done = await call(callbackHandler, { origin: OTHER_ORIGIN, path: url.pathname, query: url.search, session: null });
    expect(done.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
    expect((await readState()).member).toEqual({ id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 });
    expect((await call(memberHandler, { origin: OTHER_ORIGIN })).body.bilt).toEqual({ mode: 'stub', label: 'Bilt: demo stub, not connected to Bilt' });
    // The stub callback also works on the `/callback` route.
    const again = await start(OTHER_ORIGIN);
    const viaRoute = await call(callbackHandler, { origin: OTHER_ORIGIN, path: '/callback', query: `?code=stub&state=${encodeURIComponent(again.state)}`, session: null });
    expect(viaRoute.headers.get('location')).toBe(`${RETURN_TO}?bilt=connected`);
    expect(mock.calls).toHaveLength(0);
  });

  it('a stub sign-in after a live one removes the live sign-in record and keeps other server-only keys', async () => {
    await signIn({ tools: [POINTS_TOOL], results: { get_points_balance: POINTS_RESULT } });
    await withState(SESSION, (state) => ({ state: { ...state, auth: { ...state.auth, serverOnly: { ...state.auth.serverOnly, checkoutCustomerId: 'kept-value' } } }, result: null }));
    const { state } = await start(OTHER_ORIGIN);
    await call(callbackHandler, { origin: OTHER_ORIGIN, query: `?code=stub&state=${encodeURIComponent(state)}`, session: null });
    const after = await readState();
    expect(after.member?.mode).toBe('stub');
    expect(after.auth.serverOnly).toEqual({ checkoutCustomerId: 'kept-value' });
  });
});

describe('the /callback route', () => {
  it('netlify.toml sends /callback to the callback function, before the SPA catch-all', async () => {
    const toml = await readFile(new URL('../../../netlify.toml', import.meta.url), 'utf8');
    const rule = toml.indexOf('from = "/callback"');
    expect(rule).toBeGreaterThan(-1);
    expect(toml.slice(rule, rule + 120)).toContain('to = "/.netlify/functions/bilt-oauth-callback"');
    expect(rule).toBeLessThan(toml.indexOf('from = "/*"'));
  });

  it('the dev shim serves /callback with the callback function and leaves other paths alone', async () => {
    const loaded: string[] = [];
    const seen: string[] = [];
    let middleware: ((req: any, res: any, next: () => void) => Promise<void>) | undefined;
    const server = {
      middlewares: { use: (fn: typeof middleware) => (middleware = fn) },
      ssrLoadModule: async (id: string) => {
        loaded.push(id);
        return {
          default: async (req: Request) => {
            seen.push(req.url);
            return new Response(null, { status: 302, headers: { location: '/?bilt=connected' } });
          },
        };
      },
    };
    const plugin = netlifyFunctionsShim() as unknown as { configureServer(s: unknown): void };
    plugin.configureServer(server);
    const run = async (url: string) => {
      let nexted = false;
      const headers: Record<string, unknown> = {};
      const res = { statusCode: 0, headersSent: false, setHeader: (k: string, v: unknown) => (headers[k] = v), end: () => undefined };
      await middleware?.({ url, method: 'GET', headers: { host: 'localhost:45454' } }, res, () => (nexted = true));
      return { nexted, status: res.statusCode, headers };
    };

    const hit = await run('/callback?code=abc&state=xyz');
    expect(hit.nexted).toBe(false);
    expect(hit.status).toBe(302);
    expect(loaded).toEqual(['/netlify/functions/bilt-oauth-callback.ts']);
    expect(seen).toEqual(['http://localhost:45454/callback?code=abc&state=xyz']);
    for (const other of ['/callback/extra', '/callbacks', '/campaign/x', '/']) expect((await run(other)).nexted).toBe(true);
    expect(loaded).toHaveLength(1);
  });
});
