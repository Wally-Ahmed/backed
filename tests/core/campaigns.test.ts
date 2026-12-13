import { describe, expect, it } from 'vitest';
import { createCampaign, publicCampaigns, reviewCampaign } from '../../netlify/functions/_lib/core/index';
import { REVIEW_CHECKLIST } from '../../shared/types';
import type { DemoState } from '../../shared/types';
import { catchErr, connectedState, DAY_MS, deepFreeze, LATER, NOW, PANTRY, SHELTER, stubMember } from './helpers';

const VALID = {
  title: 'Books for the Grove Street Reading Room',
  category: 'school',
  neighborhood: 'West Village',
  goalPoints: 8000,
  paysFor: 'Forty picture books from a local bookshop',
  payee: 'Hudson Street Books',
  story: 'A small reading room needs new books.',
};
const ALL_TICKED = Object.fromEntries(REVIEW_CHECKLIST.map((k) => [k, true])) as Record<string, boolean>;

function withPending(): { state: DemoState; id: string } {
  const out = createCampaign(connectedState(), VALID, stubMember(), NOW);
  return { state: deepFreeze(out.state), id: out.campaign.id };
}

describe('createCampaign', () => {
  it('needs a connected member', () => {
    const err = catchErr(() => createCampaign(connectedState(null), VALID, null, NOW));
    expect(err.code).toBe('NOT_CONNECTED');
    expect(err.status).toBe(401);
  });

  it('creates a pending campaign owned by the member', () => {
    const s0 = connectedState();
    const before = JSON.stringify(s0);
    const { state, campaign } = createCampaign(s0, { ...VALID, title: `  ${VALID.title}  ` }, stubMember(), NOW);
    expect(campaign).toMatchObject({
      title: VALID.title, category: 'school', neighborhood: 'West Village', goalPoints: 8000,
      paysFor: VALID.paysFor, payee: VALID.payee, story: VALID.story,
      status: 'pending', pointsRaised: 0, supporterCount: 0, seeded: false,
      createdByMemberId: 'demo-member', organizer: { name: 'Demo member', vetted: false },
    });
    expect(campaign.sponsor).toBeUndefined();
    expect(campaign.endsAt).toBe(new Date(NOW.getTime() + 30 * DAY_MS).toISOString());
    expect(campaign.id).toMatch(/^[a-z0-9-]+$/);
    expect(state.campaigns).toHaveLength(7);
    expect(publicCampaigns(state)).toHaveLength(6); // not public yet
    expect(JSON.stringify(s0)).toBe(before);
  });

  it('gives each campaign a unique id, even with the same title', () => {
    const a = createCampaign(connectedState(), VALID, stubMember(), NOW);
    const b = createCampaign(a.state, VALID, stubMember(), NOW);
    expect(b.campaign.id).not.toBe(a.campaign.id);
    expect(new Set(b.state.campaigns.map((c) => c.id)).size).toBe(8);
  });

  it('story is optional', () => {
    const { story: _story, ...noStory } = VALID;
    expect(createCampaign(connectedState(), noStory, stubMember(), NOW).campaign.story).toBe('');
  });

  it('a non-stub member is shown by a fixed name, never its field value', () => {
    const member = stubMember({ mode: 'staging', fieldValue: 'Gold tier' });
    expect(createCampaign(connectedState(member), VALID, member, NOW).campaign.organizer).toEqual({ name: 'Bilt member', vetted: false });
  });

  it('refuses a goal of 50,001 with a message naming the cap', () => {
    const err = catchErr(() => createCampaign(connectedState(), { ...VALID, goalPoints: 50001 }, stubMember(), NOW));
    expect(err.code).toBe('VALIDATION');
    expect(err.status).toBe(400);
    expect(err.fields?.goalPoints).toContain('50,000 points');
    expect(createCampaign(connectedState(), { ...VALID, goalPoints: 50000 }, stubMember(), NOW).campaign.goalPoints).toBe(50000);
    expect(createCampaign(connectedState(), { ...VALID, goalPoints: 1 }, stubMember(), NOW).campaign.goalPoints).toBe(1);
  });

  it('refuses other bad goals', () => {
    for (const goalPoints of [0, -1, 10.5, '8000', null, undefined, Number.NaN]) {
      const err = catchErr(() => createCampaign(connectedState(), { ...VALID, goalPoints }, stubMember(), NOW));
      expect(err.fields?.goalPoints).toBeTruthy();
    }
  });

  it('reports every bad field with its own message', () => {
    const err = catchErr(() =>
      createCampaign(
        connectedState(),
        { title: 'ab', category: 'pets', neighborhood: 'x', goalPoints: 0, paysFor: 'too short', payee: 'x', story: 's'.repeat(601) },
        stubMember(),
        NOW,
      ),
    );
    expect(err.code).toBe('VALIDATION');
    expect(Object.keys(err.fields ?? {}).sort()).toEqual(['category', 'goalPoints', 'neighborhood', 'payee', 'paysFor', 'story', 'title']);
  });

  it('enforces the length limits at their edges', () => {
    const ok = { ...VALID, title: 't'.repeat(80), neighborhood: 'n'.repeat(60), paysFor: 'p'.repeat(300), payee: 'y'.repeat(80), story: 's'.repeat(600) };
    expect(createCampaign(connectedState(), ok, stubMember(), NOW).campaign.title).toHaveLength(80);
    for (const [field, value] of [['title', 't'.repeat(81)], ['neighborhood', 'n'.repeat(61)], ['paysFor', 'p'.repeat(301)], ['payee', 'y'.repeat(81)], ['paysFor', 'p'.repeat(9)]] as const) {
      const err = catchErr(() => createCampaign(connectedState(), { ...VALID, [field]: value }, stubMember(), NOW));
      expect(Object.keys(err.fields ?? {})).toEqual([field]);
    }
  });

  it('refuses input that is not an object', () => {
    for (const bad of [null, 'text', 42, [VALID]]) {
      const err = catchErr(() => createCampaign(connectedState(), bad, stubMember(), NOW));
      expect(err.code).toBe('VALIDATION');
      expect(err.status).toBe(400);
    }
  });
});

describe('reviewCampaign', () => {
  it('approve needs all six checklist items ticked', () => {
    const { state, id } = withPending();
    for (const missing of REVIEW_CHECKLIST) {
      const err = catchErr(() => reviewCampaign(state, { campaignId: id, decision: 'approve', checklist: { ...ALL_TICKED, [missing]: false } }, LATER));
      expect(err.code).toBe('CHECKLIST_INCOMPLETE');
      expect(err.status).toBe(400);
      expect(Object.keys(err.fields ?? {})).toEqual([missing]);
    }
    const none = catchErr(() => reviewCampaign(state, { campaignId: id, decision: 'approve', checklist: {} }, LATER));
    expect(Object.keys(none.fields ?? {}).sort()).toEqual([...REVIEW_CHECKLIST].sort());
    // a truthy value that is not `true` does not count as a tick
    const truthy = catchErr(() =>
      reviewCampaign(state, { campaignId: id, decision: 'approve', checklist: { ...ALL_TICKED, payee_named: 'yes' as unknown as boolean } }, LATER),
    );
    expect(truthy.code).toBe('CHECKLIST_INCOMPLETE');
    expect(state.campaigns.find((c) => c.id === id)?.status).toBe('pending');
  });

  it('approve publishes the campaign, marks the organizer vetted and restarts the 30 days', () => {
    const { state, id } = withPending();
    const out = reviewCampaign(state, { campaignId: id, decision: 'approve', checklist: ALL_TICKED }, LATER);
    expect(out.campaign.status).toBe('approved');
    expect(out.campaign.organizer).toEqual({ name: 'Demo member', vetted: true });
    expect(out.campaign.endsAt).toBe(new Date(LATER.getTime() + 30 * DAY_MS).toISOString());
    expect(publicCampaigns(out.state).map((c) => c.id)).toContain(id);
    expect(state.campaigns.find((c) => c.id === id)?.status).toBe('pending'); // input untouched
  });

  it('request_changes needs a note of 3 to 300 characters', () => {
    const { state, id } = withPending();
    for (const note of [undefined, '', '  ', 'no', 'n'.repeat(301)]) {
      const err = catchErr(() => reviewCampaign(state, { campaignId: id, decision: 'request_changes', note, checklist: {} }, LATER));
      expect(err.code).toBe('VALIDATION');
      expect(err.status).toBe(400);
      expect(err.fields?.note).toBeTruthy();
    }
    const out = reviewCampaign(state, { campaignId: id, decision: 'request_changes', note: 'Name the payee in full.', checklist: {} }, LATER);
    expect(out.campaign.status).toBe('changes_requested');
    expect(out.campaign.reviewNote).toBe('Name the payee in full.');
    expect(publicCampaigns(out.state).map((c) => c.id)).not.toContain(id);
  });

  it('a campaign with changes requested can still be approved, and the old note goes', () => {
    const { state, id } = withPending();
    const asked = reviewCampaign(state, { campaignId: id, decision: 'request_changes', note: 'Name the payee.', checklist: {} }, LATER);
    const out = reviewCampaign(asked.state, { campaignId: id, decision: 'approve', checklist: ALL_TICKED }, LATER);
    expect(out.campaign.status).toBe('approved');
    expect(out.campaign.reviewNote).toBeUndefined();
  });

  it('reject sets rejected, with an optional note', () => {
    const { state, id } = withPending();
    const plain = reviewCampaign(state, { campaignId: id, decision: 'reject', checklist: {} }, LATER);
    expect(plain.campaign.status).toBe('rejected');
    expect(plain.campaign.reviewNote).toBeUndefined();
    const noted = reviewCampaign(state, { campaignId: id, decision: 'reject', note: 'Not a neighborhood campaign.', checklist: {} }, LATER);
    expect(noted.campaign.reviewNote).toBe('Not a neighborhood campaign.');
    expect(publicCampaigns(noted.state).map((c) => c.id)).not.toContain(id);
  });

  it('refuses to decide a campaign that is already approved, funded or rejected', () => {
    const { state, id } = withPending();
    const approved = reviewCampaign(state, { campaignId: id, decision: 'approve', checklist: ALL_TICKED }, LATER).state;
    const rejected = reviewCampaign(state, { campaignId: id, decision: 'reject', checklist: {} }, LATER).state;
    const cases: Array<[DemoState, string]> = [[approved, id], [rejected, id], [state, PANTRY], [state, SHELTER]];
    for (const [s, campaignId] of cases) {
      for (const decision of ['approve', 'request_changes', 'reject'] as const) {
        const err = catchErr(() => reviewCampaign(s, { campaignId, decision, note: 'A valid note.', checklist: ALL_TICKED }, LATER));
        expect(err.code).toBe('NOT_REVIEWABLE');
        expect(err.status).toBe(409);
      }
    }
  });

  it('unknown campaign is 404; unknown decision is a validation error', () => {
    const { state, id } = withPending();
    expect(catchErr(() => reviewCampaign(state, { campaignId: 'nope', decision: 'approve', checklist: ALL_TICKED }, LATER)).code).toBe('NOT_FOUND');
    const err = catchErr(() => reviewCampaign(state, { campaignId: id, decision: 'publish' as 'approve', checklist: ALL_TICKED }, LATER));
    expect(err.code).toBe('VALIDATION');
    expect(err.fields?.decision).toBeTruthy();
  });
});
