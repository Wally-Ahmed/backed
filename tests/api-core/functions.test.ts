import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import campaignsHandler from '../../netlify/functions/campaigns';
import donateHandler from '../../netlify/functions/donate';
import resetHandler from '../../netlify/functions/reset-demo';
import reviewHandler from '../../netlify/functions/review';
import { createMemoryStore, setStoreForTests, withState } from '../../netlify/functions/_lib/store/index';
import type { Store } from '../../netlify/functions/_lib/store/index';
import { REVIEW_CHECKLIST } from '../../shared/types';
import type { Campaign, DemoState, Member } from '../../shared/types';

type Handler = (req: Request) => Promise<Response>;
const SESSION = 'test-session-0001';
const PANTRY = 'christopher-street-pantry';
const SHELTER = 'carmine-shelter-meals';
const ALL_TICKED = Object.fromEntries(REVIEW_CHECKLIST.map((k) => [k, true]));
const VALID_CAMPAIGN = {
  title: 'Books for the Grove Street Reading Room',
  category: 'school',
  neighborhood: 'West Village',
  goalPoints: 8000,
  paysFor: 'Forty picture books from a local bookshop',
  payee: 'Hudson Street Books',
};

function stubMember(): Member {
  return { id: 'demo-member', mode: 'stub', fieldLabel: 'Points balance (demo)', fieldValue: '12,400 pts', pointsBalance: 12400 };
}

interface CallOptions { method?: string; query?: string; body?: unknown; rawBody?: string; session?: string | null }

async function call(handler: Handler, opts: CallOptions = {}): Promise<{ status: number; body: any; text: string; headers: Headers }> {
  const headers = new Headers();
  const session = opts.session === undefined ? SESSION : opts.session;
  if (session !== null) headers.set('x-backed-demo-session', session);
  const init: RequestInit = { method: opts.method ?? 'GET', headers };
  if (opts.rawBody !== undefined) init.body = opts.rawBody;
  else if (opts.body !== undefined) {
    headers.set('content-type', 'application/json');
    init.body = JSON.stringify(opts.body);
  }
  const res = await handler(new Request(`http://localhost/.netlify/functions/x${opts.query ?? ''}`, init));
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, text, headers: res.headers };
}

/** Connecting is another leg's job; the tests put the stub member straight into the session. */
async function connect(session = SESSION, patch: (state: DemoState) => DemoState = (s) => s): Promise<void> {
  await withState(session, (state) => ({ state: patch({ ...state, member: stubMember() }), result: null }));
}

const donateBody = (points = 100, key = 'idem-key-0001', campaignId = PANTRY) => ({ campaignId, points, idempotencyKey: key });
const pantryOf = (campaigns: Campaign[]) => campaigns.find((c) => c.id === PANTRY) as Campaign;

beforeEach(() => {
  setStoreForTests(createMemoryStore());
});
afterEach(() => {
  setStoreForTests(null);
  vi.restoreAllMocks();
});

describe('session header', () => {
  it('a missing or malformed session id is a 400 on every function', async () => {
    const cases: Array<[Handler, string]> = [[campaignsHandler, 'GET'], [campaignsHandler, 'POST'], [reviewHandler, 'GET'], [reviewHandler, 'POST'], [donateHandler, 'POST'], [resetHandler, 'POST']];
    for (const [handler, method] of cases) {
      for (const session of [null, 'short', 'has space in it', 'x'.repeat(65), 'semi;colon-id', '../../etc/passwd']) {
        const res = await call(handler, { method, session, body: method === 'POST' ? {} : undefined });
        expect(res.status).toBe(400);
        expect(res.body.error.code).toBe('BAD_SESSION');
      }
    }
  });

  it('accepts 8 and 64 character ids and a UUID', async () => {
    for (const session of ['abcd-123', 'A'.repeat(64), '3f2b8c1e-9d4a-4b7e-8f1a-2c3d4e5f6a7b']) {
      expect((await call(campaignsHandler, { session })).status).toBe(200);
    }
  });
});

describe('campaigns GET', () => {
  it('lists the six seeded campaigns with the pantry numbers', async () => {
    const res = await call(campaignsHandler);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(res.body).sort()).toEqual(['bilt', 'campaigns', 'member', 'mine']);
    expect(res.body.campaigns).toHaveLength(6);
    expect(res.body.campaigns.filter((c: Campaign) => c.status === 'approved')).toHaveLength(5);
    expect(res.body.campaigns.filter((c: Campaign) => c.status === 'funded')).toHaveLength(1);
    const pantry = pantryOf(res.body.campaigns);
    expect(pantry.pointsRaised).toBe(34300);
    expect(pantry.goalPoints).toBe(50000);
    expect(pantry.supporterCount).toBe(49);
    expect(pantry.sponsor?.matchUsedCents).toBe(14700);
    expect(res.body.mine).toEqual([]);
    expect(res.body.member).toBeNull();
    expect(['stub', 'staging']).toContain(res.body.bilt.mode);
    expect(typeof res.body.bilt.label).toBe('string');
    expect(res.body.bilt.label.length).toBeGreaterThan(0);
  });

  it('shows the connected member as a public member', async () => {
    await connect();
    const res = await call(campaignsHandler);
    expect(res.body.member).toEqual(stubMember());
  });

  it('returns one public campaign by id, and 404 for anything else', async () => {
    const one = await call(campaignsHandler, { query: `?id=${PANTRY}` });
    expect(one.status).toBe(200);
    expect(Object.keys(one.body).sort()).toEqual(['bilt', 'campaign', 'member']);
    expect(one.body.campaign.id).toBe(PANTRY);
    expect((await call(campaignsHandler, { query: `?id=${SHELTER}` })).body.campaign.status).toBe('funded');
    for (const query of ['?id=no-such-campaign', '?id=']) {
      const res = await call(campaignsHandler, { query });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('other methods are refused', async () => {
    const res = await call(campaignsHandler, { method: 'DELETE' });
    expect(res.status).toBe(405);
    expect(res.body.error.code).toBe('METHOD_NOT_ALLOWED');
  });
});

describe('donate', () => {
  it('without a connected member is a 401', async () => {
    const res = await call(donateHandler, { method: 'POST', body: donateBody() });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NOT_CONNECTED');
    expect(pantryOf((await call(campaignsHandler)).body.campaigns).pointsRaised).toBe(34300);
  });

  it('returns the full 50th-supporter result', async () => {
    await connect();
    const res = await call(donateHandler, { method: 'POST', body: donateBody(100) });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(res.body).sort()).toEqual(['bilt', 'campaign', 'donation', 'match', 'member']);

    expect(res.body.match).toEqual({ unlockedCents: 300, newSupporter: true, supporterNumber: 50, budgetExhausted: true });
    expect(res.body.campaign.id).toBe(PANTRY);
    expect(res.body.campaign.pointsRaised).toBe(34400);
    expect(res.body.campaign.supporterCount).toBe(50);
    expect(res.body.campaign.sponsor.matchUsedCents).toBe(15000);
    expect(res.body.campaign.sponsor.matchBudgetCents).toBe(15000);
    expect(res.body.donation).toMatchObject({
      campaignId: PANTRY, memberId: 'demo-member', points: 100, newSupporter: true, matchCents: 300, idempotencyKey: 'idem-key-0001',
    });
    expect(typeof res.body.donation.id).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.donation.createdAt))).toBe(false);
    expect(res.body.member).toEqual({ ...stubMember(), pointsBalance: 12300, fieldValue: '12,300 pts' });

    // and it was saved
    const list = await call(campaignsHandler);
    expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34400);
    expect(pantryOf(list.body.campaigns).supporterCount).toBe(50);
    expect(list.body.member.pointsBalance).toBe(12300);
  });

  it('the member comes from the session, never from the request body', async () => {
    await connect();
    const res = await call(donateHandler, { method: 'POST', body: { ...donateBody(100), memberId: 'someone-else' } });
    expect(res.status).toBe(200);
    expect(res.body.donation.memberId).toBe('demo-member');
    expect(res.body.member.pointsBalance).toBe(12300);
  });

  it('a repeated request with the same key changes nothing the second time', async () => {
    await connect();
    const first = await call(donateHandler, { method: 'POST', body: donateBody(100) });
    const again = await call(donateHandler, { method: 'POST', body: donateBody(100) });
    expect(again.status).toBe(200);
    expect(again.body.donation).toEqual(first.body.donation);
    expect(again.body.match).toEqual(first.body.match);
    expect(again.body.member.pointsBalance).toBe(12300);
    expect(pantryOf((await call(campaignsHandler)).body.campaigns).pointsRaised).toBe(34400);
  });

  it('a second donation by the same member unlocks nothing and keeps the supporter count', async () => {
    await connect();
    await call(donateHandler, { method: 'POST', body: donateBody(100, 'idem-key-0001') });
    const res = await call(donateHandler, { method: 'POST', body: donateBody(500, 'idem-key-0002') });
    expect(res.body.match).toEqual({ unlockedCents: 0, newSupporter: false, supporterNumber: 50, budgetExhausted: true });
    expect(res.body.campaign.pointsRaised).toBe(34900);
    expect(res.body.campaign.sponsor.matchUsedCents).toBe(15000);
  });

  it('two requests sent at the same moment both land', async () => {
    await connect();
    const [a, b] = await Promise.all([
      call(donateHandler, { method: 'POST', body: donateBody(100, 'idem-key-000a') }),
      call(donateHandler, { method: 'POST', body: donateBody(500, 'idem-key-000b') }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const list = await call(campaignsHandler);
    expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34900);
    expect(pantryOf(list.body.campaigns).supporterCount).toBe(50);
    expect(pantryOf(list.body.campaigns).sponsor?.matchUsedCents).toBe(15000);
    expect(list.body.member.pointsBalance).toBe(11800);
  });

  it('refuses bad input with the right status', async () => {
    await connect();
    const post = (opts: CallOptions) => call(donateHandler, { method: 'POST', ...opts });

    const overBalance = await post({ body: donateBody(12401) });
    expect(overBalance.status).toBe(400);
    expect(overBalance.body.error.code).toBe('INSUFFICIENT_POINTS');

    const funded = await post({ body: donateBody(100, 'idem-key-0002', SHELTER) });
    expect(funded.status).toBe(409);
    expect(funded.body.error.code).toBe('CAMPAIGN_FUNDED');

    const unknown = await post({ body: donateBody(100, 'idem-key-0003', 'nope') });
    expect(unknown.status).toBe(404);

    for (const points of [0, -1, 2.5, 50001, '100']) {
      const res = await post({ body: { campaignId: PANTRY, points, idempotencyKey: 'idem-key-0004' } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION');
      expect(res.body.error.fields.points).toBeTruthy();
    }
    const noKey = await post({ body: { campaignId: PANTRY, points: 100 } });
    expect(noKey.status).toBe(400);
    expect(noKey.body.error.fields.idempotencyKey).toBeTruthy();

    for (const rawBody of ['{not json', '', '[1,2]', '"text"']) {
      const res = await post({ rawBody });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('BAD_JSON');
    }
    const big = await post({ rawBody: JSON.stringify({ ...donateBody(), pad: 'x'.repeat(21 * 1024) }) });
    expect(big.status).toBe(413);
    expect(big.body.error.code).toBe('TOO_LARGE');
    // 20 KB is measured in bytes: 7,000 three-byte characters is 21,000 bytes
    const wide = await post({ rawBody: JSON.stringify({ ...donateBody(), pad: '€'.repeat(7000) }) });
    expect(wide.status).toBe(413);

    expect((await call(donateHandler, { method: 'GET' })).status).toBe(405);

    // none of the refusals changed anything
    const list = await call(campaignsHandler);
    expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34300);
    expect(list.body.member.pointsBalance).toBe(12400);
  });
});

describe('create and review', () => {
  it('creating needs a member', async () => {
    const res = await call(campaignsHandler, { method: 'POST', body: VALID_CAMPAIGN });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('NOT_CONNECTED');
  });

  it('a goal of 50,001 is refused with a field message', async () => {
    await connect();
    const res = await call(campaignsHandler, { method: 'POST', body: { ...VALID_CAMPAIGN, goalPoints: 50001 } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
    expect(res.body.error.fields.goalPoints).toContain('50,000 points');
    expect((await call(reviewHandler)).body.queue).toEqual([]);
  });

  it('create, then approve, then the campaign appears in campaigns', async () => {
    await connect();
    const created = await call(campaignsHandler, { method: 'POST', body: VALID_CAMPAIGN });
    expect(created.status).toBe(201);
    const id: string = created.body.campaign.id;
    expect(created.body.campaign).toMatchObject({ status: 'pending', pointsRaised: 0, supporterCount: 0, seeded: false, organizer: { name: 'Demo member', vetted: false } });

    // not public yet: in `mine` and in the review queue, readable by its owner, not donatable
    const before = await call(campaignsHandler);
    expect(before.body.campaigns.map((c: Campaign) => c.id)).not.toContain(id);
    expect(before.body.mine.map((c: Campaign) => c.id)).toEqual([id]);
    expect((await call(campaignsHandler, { query: `?id=${id}` })).status).toBe(200);
    expect((await call(reviewHandler)).body.queue.map((c: Campaign) => c.id)).toEqual([id]);
    const early = await call(donateHandler, { method: 'POST', body: donateBody(100, 'idem-key-0001', id) });
    expect(early.status).toBe(409);
    expect(early.body.error.code).toBe('CAMPAIGN_NOT_APPROVED');

    // approve needs all six ticks
    const partial = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'approve', checklist: { ...ALL_TICKED, payee_named: false } } });
    expect(partial.status).toBe(400);
    expect(partial.body.error.code).toBe('CHECKLIST_INCOMPLETE');
    const noChecklist = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'approve' } });
    expect(noChecklist.body.error.code).toBe('CHECKLIST_INCOMPLETE');

    // request_changes needs a note
    const noNote = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'request_changes', checklist: {} } });
    expect(noNote.status).toBe(400);
    expect(noNote.body.error.fields.note).toBeTruthy();
    const asked = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'request_changes', note: 'Name the payee in full.', checklist: {} } });
    expect(asked.status).toBe(200);
    expect(asked.body.campaign).toMatchObject({ status: 'changes_requested', reviewNote: 'Name the payee in full.' });
    expect((await call(reviewHandler)).body.queue.map((c: Campaign) => c.id)).toEqual([id]);

    const approved = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'approve', checklist: ALL_TICKED } });
    expect(approved.status).toBe(200);
    expect(approved.body.campaign).toMatchObject({ id, status: 'approved', organizer: { name: 'Demo member', vetted: true } });

    const after = await call(campaignsHandler);
    expect(after.body.campaigns).toHaveLength(7);
    expect(after.body.campaigns.map((c: Campaign) => c.id)).toContain(id);
    expect(after.body.mine).toEqual([]);
    expect((await call(reviewHandler)).body.queue).toEqual([]);

    // deciding it again is refused
    const twice = await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'reject', checklist: {} } });
    expect(twice.status).toBe(409);
    expect(twice.body.error.code).toBe('NOT_REVIEWABLE');

    // and it now takes points
    const given = await call(donateHandler, { method: 'POST', body: donateBody(100, 'idem-key-0002', id) });
    expect(given.status).toBe(200);
    expect(given.body.match).toEqual({ unlockedCents: 0, newSupporter: true, supporterNumber: 1, budgetExhausted: false });
  });

  it('an unpublished campaign is hidden from a session without its owner', async () => {
    await connect();
    const created = await call(campaignsHandler, { method: 'POST', body: VALID_CAMPAIGN });
    const id: string = created.body.campaign.id;
    await withState(SESSION, (state) => ({ state: { ...state, member: null }, result: null })); // disconnected
    expect((await call(campaignsHandler, { query: `?id=${id}` })).status).toBe(404);
    expect((await call(campaignsHandler)).body.mine).toEqual([]);
    expect((await call(campaignsHandler, { query: `?id=${id}`, session: 'another-session-01' })).status).toBe(404);
  });

  it('review refuses a seeded campaign, an unknown one, and other methods', async () => {
    const seeded = await call(reviewHandler, { method: 'POST', body: { campaignId: PANTRY, decision: 'approve', checklist: ALL_TICKED } });
    expect(seeded.status).toBe(409);
    const unknown = await call(reviewHandler, { method: 'POST', body: { campaignId: 'nope', decision: 'approve', checklist: ALL_TICKED } });
    expect(unknown.status).toBe(404);
    expect((await call(reviewHandler, { method: 'PUT' })).status).toBe(405);
  });
});

describe('a new session id', () => {
  function countingStore(): Store & { sets: string[] } {
    const inner = createMemoryStore();
    const sets: string[] = [];
    return { sets, get: (k) => inner.get(k), set: (k, v) => (sets.push(k), inner.set(k, v)), delete: (k) => inner.delete(k) };
  }

  it('reading campaigns, the review queue or a refused donation writes nothing to the store', async () => {
    const store = countingStore();
    setStoreForTests(store);
    for (let i = 0; i < 4; i += 1) {
      const session = `brand-new-session-${i}`;
      const list = await call(campaignsHandler, { session });
      expect(list.status).toBe(200);
      expect(list.body.campaigns).toHaveLength(6);
      expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34300);
      expect((await call(campaignsHandler, { session, query: `?id=${PANTRY}` })).status).toBe(200);
      expect((await call(reviewHandler, { session })).body.queue).toEqual([]);
      expect((await call(donateHandler, { method: 'POST', session, body: donateBody(100) })).status).toBe(401);
    }
    expect(store.sets).toEqual([]);
  });

  it('the first change writes the document once, and the next read sees it', async () => {
    const store = countingStore();
    setStoreForTests(store);
    await call(campaignsHandler);
    await connect();
    expect(store.sets).toEqual([`session/${SESSION}`]);
    const given = await call(donateHandler, { method: 'POST', body: donateBody(100) });
    expect(given.status).toBe(200);
    expect(store.sets).toHaveLength(2);
    const list = await call(campaignsHandler);
    expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34400);
    expect(list.body.member.pointsBalance).toBe(12300);
    expect(store.sets).toHaveLength(2);
  });

  it('reset-demo still writes the fresh seed', async () => {
    const store = countingStore();
    setStoreForTests(store);
    expect((await call(resetHandler, { method: 'POST' })).status).toBe(200);
    expect(store.sets).toEqual([`session/${SESSION}`]);
    expect(JSON.parse((await store.get(`session/${SESSION}`)) as string).campaigns).toHaveLength(6);
  });
});

describe('reset-demo', () => {
  it('restores the seed numbers and disconnects the member', async () => {
    await connect();
    await call(donateHandler, { method: 'POST', body: donateBody(1400) });
    await call(campaignsHandler, { method: 'POST', body: VALID_CAMPAIGN });
    expect(pantryOf((await call(campaignsHandler)).body.campaigns).pointsRaised).toBe(35700);

    const res = await call(resetHandler, { method: 'POST' });
    expect(res.status).toBe(200);
    expect(res.body.member).toBeNull();
    expect(res.body.campaigns).toHaveLength(6);
    const pantry = pantryOf(res.body.campaigns);
    expect(pantry.pointsRaised).toBe(34300);
    expect(pantry.supporterCount).toBe(49);
    expect(pantry.sponsor?.matchUsedCents).toBe(14700);

    const list = await call(campaignsHandler);
    expect(list.body.member).toBeNull();
    expect(list.body.mine).toEqual([]);
    expect(pantryOf(list.body.campaigns).pointsRaised).toBe(34300);
    expect((await call(reviewHandler)).body.queue).toEqual([]);

    // after reconnecting, the 50th-supporter moment is available again
    await connect();
    const again = await call(donateHandler, { method: 'POST', body: donateBody(100) });
    expect(again.body.match).toEqual({ unlockedCents: 300, newSupporter: true, supporterNumber: 50, budgetExhausted: true });
  });

  it('resets only its own session, and only on POST', async () => {
    await connect('other-session-0001');
    await call(donateHandler, { method: 'POST', body: donateBody(100), session: 'other-session-0001' });
    await call(resetHandler, { method: 'POST' });
    expect(pantryOf((await call(campaignsHandler, { session: 'other-session-0001' })).body.campaigns).pointsRaised).toBe(34400);
    expect((await call(resetHandler, { method: 'GET' })).status).toBe(405);
  });
});

describe('what never leaves the server', () => {
  it('no response carries auth state, server-only data or extra member fields', async () => {
    const SECRETS = ['PENDING-STATE-MARKER-1', 'SERVER-ONLY-MARKER-2', 'RETURN-TO-MARKER-3', 'MEMBER-EXTRA-MARKER-4'];
    await connect(SESSION, (state) => ({
      ...state,
      member: { ...stubMember(), hidden: SECRETS[3] } as Member,
      auth: { pendingState: SECRETS[0], returnTo: `/${SECRETS[2]}`, serverOnly: { token: SECRETS[1] } },
    }));
    const created = await call(campaignsHandler, { method: 'POST', body: VALID_CAMPAIGN });
    const id: string = created.body.campaign.id;
    const responses = [
      created,
      await call(campaignsHandler),
      await call(campaignsHandler, { query: `?id=${PANTRY}` }),
      await call(campaignsHandler, { query: `?id=${id}` }),
      await call(donateHandler, { method: 'POST', body: donateBody(100) }),
      await call(donateHandler, { method: 'POST', body: donateBody(12401, 'idem-key-0009') }),
      await call(reviewHandler),
      await call(reviewHandler, { method: 'POST', body: { campaignId: id, decision: 'approve', checklist: ALL_TICKED } }),
      await call(campaignsHandler, { query: '?id=nope' }),
      await call(resetHandler, { method: 'POST' }),
    ];
    for (const res of responses) {
      for (const secret of SECRETS) expect(res.text).not.toContain(secret);
      expect(res.text).not.toContain('serverOnly');
      expect(res.text).not.toContain('pendingState');
      expect(res.body).not.toHaveProperty('auth');
    }
  });

  it('an unexpected failure is a generic 500 that does not echo the cause', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken: Store = {
      get: async () => {
        throw new Error('disk exploded at /very/private/path');
      },
      set: async () => undefined,
      delete: async () => undefined,
    };
    setStoreForTests(broken);
    for (const [handler, method] of [[campaignsHandler, 'GET'], [reviewHandler, 'GET'], [donateHandler, 'POST']] as Array<[Handler, string]>) {
      const res = await call(handler, { method, body: method === 'POST' ? donateBody() : undefined });
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL');
      expect(res.text).not.toContain('private');
      expect(res.text).not.toContain('exploded');
    }
    expect(logged).toHaveBeenCalled();
    for (const args of logged.mock.calls) for (const a of args) expect(typeof a).toBe('string'); // message only, no error object or stack
  });
});
