import { describe, expect, it } from 'vitest';
import { donate, memberWithLedgerBalance, publicCampaigns, seedState } from '../../netlify/functions/_lib/core/index';
import type { DemoState } from '../../shared/types';
import { campaignOf, catchErr, connectedState, DAY_MS, deepFreeze, FRIDGE, key, LATER, NOW, PANTRY, ROBOTICS, SHELTER, stubMember } from './helpers';

const give = (state: DemoState, campaignId: string, points: number, k: string, memberId = 'demo-member') =>
  donate(state, { campaignId, memberId, points, idempotencyKey: k }, LATER);

describe('seedState and publicCampaigns', () => {
  it('seeds six campaigns, empty ledgers, no member, empty auth', () => {
    const s = seedState(NOW);
    expect(s.version).toBe(1);
    expect(s.seededAt).toBe(NOW.toISOString());
    expect(s.campaigns).toHaveLength(6);
    expect(s.donations).toEqual([]);
    expect(s.sponsorContributions).toEqual([]);
    expect(s.checkouts).toEqual([]);
    expect(s.member).toBeNull();
    expect(s.auth).toEqual({});
  });

  it('public campaigns are the approved and funded ones only', () => {
    const s = seedState(NOW);
    expect(publicCampaigns(s).map((c) => c.status).sort()).toEqual(['approved', 'approved', 'approved', 'approved', 'approved', 'funded']);
    s.campaigns[1].status = 'pending';
    s.campaigns[2].status = 'changes_requested';
    s.campaigns[3].status = 'rejected';
    expect(publicCampaigns(s).map((c) => c.id)).toEqual([PANTRY, 'bedford-winter-coats', SHELTER]);
  });
});

describe('donate: the 50th supporter and the sponsor cap', () => {
  it('the 50th supporter unlocks 300 cents and the budget reads 15000 of 15000', () => {
    const s0 = connectedState();
    const before = JSON.stringify(s0);
    const out = give(s0, PANTRY, 100, key(1));

    expect(out.match).toEqual({ unlockedCents: 300, newSupporter: true, supporterNumber: 50, budgetExhausted: true });
    expect(out.campaign.supporterCount).toBe(50);
    expect(out.campaign.pointsRaised).toBe(34400);
    expect(out.campaign.status).toBe('approved');
    expect(out.campaign.sponsor?.matchUsedCents).toBe(15000);
    expect(out.campaign.sponsor?.matchBudgetCents).toBe(15000);

    expect(out.donation).toMatchObject({
      campaignId: PANTRY, memberId: 'demo-member', points: 100, newSupporter: true, matchCents: 300,
      idempotencyKey: key(1), createdAt: LATER.toISOString(),
    });
    expect(out.state.donations).toHaveLength(1);
    expect(out.state.sponsorContributions).toHaveLength(1);
    expect(out.state.sponsorContributions[0]).toMatchObject({
      campaignId: PANTRY, kind: 'match', amountCents: 300, donationId: out.donation.id, createdAt: LATER.toISOString(),
    });
    expect(campaignOf(out.state, PANTRY)).toEqual(out.campaign);

    // the input state was frozen and is unchanged
    expect(JSON.stringify(s0)).toBe(before);
    expect(out.state).not.toBe(s0);
    expect(campaignOf(s0, PANTRY).supporterCount).toBe(49);
  });

  it('a 51st new supporter gets 0 and the budget stays at 15000', () => {
    const s1 = deepFreeze(give(connectedState(), PANTRY, 100, key(1)).state);
    const out = give(s1, PANTRY, 100, key(2), 'member-2');
    expect(out.match).toEqual({ unlockedCents: 0, newSupporter: true, supporterNumber: 51, budgetExhausted: true });
    expect(out.donation.matchCents).toBe(0);
    expect(out.campaign.supporterCount).toBe(51);
    expect(out.campaign.sponsor?.matchUsedCents).toBe(15000);
    expect(out.state.sponsorContributions).toHaveLength(1); // no zero-amount record
    // rule 8: another member's donation never touches the connected member's balance
    expect(out.state.member?.pointsBalance).toBe(12300);
  });

  it('a repeat backer gets 0 and does not change supporterCount', () => {
    const s1 = deepFreeze(give(connectedState(), FRIDGE, 100, key(1)).state);
    expect(campaignOf(s1, FRIDGE).supporterCount).toBe(18);
    expect(campaignOf(s1, FRIDGE).sponsor?.matchUsedCents).toBe(3600); // 3400 + 200, budget not exhausted

    const out = give(s1, FRIDGE, 500, key(2));
    expect(out.match).toEqual({ unlockedCents: 0, newSupporter: false, supporterNumber: 18, budgetExhausted: false });
    expect(out.campaign.supporterCount).toBe(18);
    expect(out.campaign.sponsor?.matchUsedCents).toBe(3600);
    expect(out.campaign.pointsRaised).toBe(8600 + 100 + 500);
    expect(out.state.sponsorContributions).toHaveLength(1);
  });

  it('the match is cut to what is left of the budget', () => {
    const s = seedState(NOW);
    s.member = stubMember();
    campaignOf(s, PANTRY).sponsor!.matchUsedCents = 14900; // 100 left, 300 per supporter
    const out = give(deepFreeze(s), PANTRY, 100, key(1));
    expect(out.match.unlockedCents).toBe(100);
    expect(out.match.budgetExhausted).toBe(true);
    expect(out.campaign.sponsor?.matchUsedCents).toBe(15000);
  });

  it('matchUsedCents never passes the budget, whatever the number of new supporters', () => {
    let s = connectedState();
    for (let i = 0; i < 60; i += 1) {
      s = give(s, PANTRY, 1, key(i), `member-${i}`).state;
      const sponsor = campaignOf(s, PANTRY).sponsor!;
      expect(sponsor.matchUsedCents).toBeLessThanOrEqual(sponsor.matchBudgetCents);
    }
    expect(campaignOf(s, PANTRY).sponsor!.matchUsedCents).toBe(15000);
    expect(campaignOf(s, PANTRY).supporterCount).toBe(109);
    expect(s.sponsorContributions.reduce((sum, c) => sum + c.amountCents, 0)).toBe(300);
  });

  it('a campaign with no sponsor gives no match and budgetExhausted false', () => {
    const out = give(connectedState(), ROBOTICS, 100, key(1));
    expect(out.match).toEqual({ unlockedCents: 0, newSupporter: true, supporterNumber: 23, budgetExhausted: false });
    expect(out.state.sponsorContributions).toEqual([]);
  });
});

describe('donate: idempotency', () => {
  it('a repeated key returns the first result and changes nothing', () => {
    const first = give(connectedState(), PANTRY, 100, key(1));
    const s1 = deepFreeze(first.state);
    const replay = give(s1, PANTRY, 100, key(1));
    expect(replay.state).toBe(s1);
    expect(replay.donation).toEqual(first.donation);
    expect(replay.match).toEqual({ unlockedCents: 300, newSupporter: true, supporterNumber: 50, budgetExhausted: true });
    expect(replay.campaign).toEqual(first.campaign);
    expect(s1.donations).toHaveLength(1);
    expect(s1.member?.pointsBalance).toBe(12300);
  });

  it('a repeated key with a different amount still returns the first donation', () => {
    const first = give(connectedState(), PANTRY, 100, key(1));
    const replay = give(first.state, PANTRY, 1400, key(1));
    expect(replay.state).toBe(first.state);
    expect(replay.donation.points).toBe(100);
  });

  it('the replay of the donation that funded the campaign returns that result, not an error', () => {
    const first = give(connectedState(), FRIDGE, 12000, key(1));
    expect(first.campaign.status).toBe('funded');
    const replay = give(first.state, FRIDGE, 12000, key(1));
    expect(replay.state).toBe(first.state);
    expect(replay.donation).toEqual(first.donation);
    expect(replay.campaign.status).toBe('funded');
  });

  it('the same key from another member is a separate donation', () => {
    const first = give(connectedState(), ROBOTICS, 100, key(1));
    const other = give(first.state, ROBOTICS, 100, key(1), 'member-2');
    expect(other.donation.id).not.toBe(first.donation.id);
    expect(other.state.donations).toHaveLength(2);
  });

  it('the key is required and must be 8 to 100 characters', () => {
    const s = connectedState();
    for (const bad of [undefined, '', '1234567', 'x'.repeat(101), 12345678]) {
      const err = catchErr(() => donate(s, { campaignId: PANTRY, memberId: 'demo-member', points: 100, idempotencyKey: bad as string }, LATER));
      expect(err.code).toBe('VALIDATION');
      expect(err.status).toBe(400);
      expect(err.fields?.idempotencyKey).toBeTruthy();
    }
    expect(give(s, PANTRY, 100, '12345678').donation.points).toBe(100);
    expect(give(s, PANTRY, 100, 'x'.repeat(100)).donation.points).toBe(100);
  });
});

describe('donate: goal clamp and funded', () => {
  it('clamps to the points left, sets funded, then refuses more', () => {
    // fridge: 8,600 of 20,000 raised, so 11,400 left
    const out = give(connectedState(), FRIDGE, 12000, key(1));
    expect(out.donation.points).toBe(11400);
    expect(out.campaign.pointsRaised).toBe(20000);
    expect(out.campaign.goalPoints).toBe(20000);
    expect(out.campaign.status).toBe('funded');
    expect(out.state.member?.pointsBalance).toBe(1000); // only the points given leave the balance
    expect(out.state.member?.fieldValue).toBe('1,000 pts');

    const s1 = deepFreeze(out.state);
    for (const memberId of ['demo-member', 'member-2']) {
      const err = catchErr(() => give(s1, FRIDGE, 100, key(`after-${memberId}`), memberId));
      expect(err.code).toBe('CAMPAIGN_FUNDED');
      expect(err.status).toBe(409);
    }
    expect(campaignOf(s1, FRIDGE).pointsRaised).toBe(20000);
  });

  it('an exact fill reaches the goal and sets funded', () => {
    const out = give(connectedState(), FRIDGE, 11400, key(1));
    expect(out.donation.points).toBe(11400);
    expect(out.campaign.status).toBe('funded');
  });

  it('a campaign already at its goal accepts nothing, even if still marked approved', () => {
    const s = seedState(NOW);
    s.member = stubMember();
    campaignOf(s, ROBOTICS).pointsRaised = 12000;
    const err = catchErr(() => give(deepFreeze(s), ROBOTICS, 100, key(1)));
    expect(err.code).toBe('CAMPAIGN_FUNDED');
    expect(err.status).toBe(409);
  });

  it('the seeded funded campaign refuses points', () => {
    const err = catchErr(() => give(connectedState(), SHELTER, 100, key(1)));
    expect(err.code).toBe('CAMPAIGN_FUNDED');
    expect(err.status).toBe(409);
  });
});

describe('donate: refusals', () => {
  it('only approved campaigns accept points', () => {
    for (const status of ['pending', 'changes_requested', 'rejected'] as const) {
      const s = seedState(NOW);
      s.member = stubMember();
      campaignOf(s, ROBOTICS).status = status;
      const err = catchErr(() => give(deepFreeze(s), ROBOTICS, 100, key(1)));
      expect(err.code).toBe('CAMPAIGN_NOT_APPROVED');
      expect(err.status).toBe(409);
    }
  });

  it('an unknown campaign is a 404', () => {
    const err = catchErr(() => give(connectedState(), 'no-such-campaign', 100, key(1)));
    expect(err.code).toBe('NOT_FOUND');
    expect(err.status).toBe(404);
  });

  it('points must be an integer from 1 to 50,000', () => {
    const s = connectedState(stubMember({ pointsBalance: undefined }));
    for (const bad of [0, -5, 1.5, 50001, Number.NaN, Number.POSITIVE_INFINITY, '100', null, undefined]) {
      const err = catchErr(() => donate(s, { campaignId: ROBOTICS, memberId: 'demo-member', points: bad as number, idempotencyKey: key(1) }, LATER));
      expect(err.code).toBe('VALIDATION');
      expect(err.status).toBe(400);
      expect(err.fields?.points).toBeTruthy();
    }
    expect(give(s, ROBOTICS, 1, key(1)).donation.points).toBe(1);
    expect(give(s, ROBOTICS, 50000, key(2)).donation.points).toBe(6900); // clamped to what is left of 12,000
  });

  it('a donation above the member balance is refused and nothing changes', () => {
    const s = connectedState(stubMember({ pointsBalance: 50, fieldValue: '50 pts' }));
    const err = catchErr(() => give(s, PANTRY, 100, key(1)));
    expect(err.code).toBe('INSUFFICIENT_POINTS');
    expect(err.status).toBe(400);
    expect(s.member?.pointsBalance).toBe(50);
    expect(campaignOf(s, PANTRY).pointsRaised).toBe(34300);
    // exactly the balance is allowed and leaves 0
    const ok = give(s, PANTRY, 50, key(2));
    expect(ok.state.member?.pointsBalance).toBe(0);
    expect(ok.state.member?.fieldValue).toBe('0 pts');
  });

  it('the balance check uses the points asked for, not the clamped amount', () => {
    const s = seedState(NOW);
    s.member = stubMember({ pointsBalance: 1000, fieldValue: '1,000 pts' });
    campaignOf(s, ROBOTICS).pointsRaised = 11500; // 500 left
    const err = catchErr(() => give(deepFreeze(s), ROBOTICS, 1400, key(1)));
    expect(err.code).toBe('INSUFFICIENT_POINTS');
  });

  it('a missing member id is NOT_CONNECTED 401', () => {
    const err = catchErr(() => give(connectedState(), PANTRY, 100, key(1), ''));
    expect(err.code).toBe('NOT_CONNECTED');
    expect(err.status).toBe(401);
  });
});

describe('donate: campaign end date', () => {
  const endOf = (state: DemoState, id: string) => new Date(campaignOf(state, id).endsAt).getTime();
  const at = (state: DemoState, ms: number, k: string, points = 100) =>
    donate(state, { campaignId: PANTRY, memberId: 'demo-member', points, idempotencyKey: k }, new Date(ms));

  it('a donation one second after endsAt is refused and changes nothing', () => {
    const s = connectedState();
    const err = catchErr(() => at(s, endOf(s, PANTRY) + 1000, key(1)));
    expect(err.code).toBe('CAMPAIGN_ENDED');
    expect(err.status).toBe(409);
    expect(err.message).toBe('This campaign has ended.');
    expect(err.name).toBe('DomainError');
    // deep-frozen input: nothing was changed, and nothing was recorded
    expect(campaignOf(s, PANTRY).pointsRaised).toBe(34300);
    expect(campaignOf(s, PANTRY).supporterCount).toBe(49);
    expect(campaignOf(s, PANTRY).sponsor?.matchUsedCents).toBe(14700);
    expect(s.donations).toEqual([]);
    expect(s.sponsorContributions).toEqual([]);
    expect(s.member?.pointsBalance).toBe(12400);
  });

  it('a donation one second before endsAt, and at endsAt exactly, is accepted', () => {
    const s = connectedState();
    const before = at(s, endOf(s, PANTRY) - 1000, key(1));
    expect(before.donation.points).toBe(100);
    expect(before.campaign.pointsRaised).toBe(34400);
    const exact = at(s, endOf(s, PANTRY), key(2));
    expect(exact.campaign.pointsRaised).toBe(34400);
  });

  it('a replay after the end returns the first result and changes nothing', () => {
    const s = connectedState();
    const first = at(s, endOf(s, PANTRY) - 1000, key(1));
    const s1 = deepFreeze(first.state);
    const replay = at(s1, endOf(s, PANTRY) + 1000, key(1), 1400);
    expect(replay.state).toBe(s1);
    expect(replay.donation).toEqual(first.donation);
    expect(replay.match).toEqual(first.match);
    // a new key after the end is still refused
    expect(catchErr(() => at(s1, endOf(s, PANTRY) + 1000, key(2))).code).toBe('CAMPAIGN_ENDED');
  });

  it('a funded or unapproved campaign past its end keeps its own refusal', () => {
    const s = seedState(NOW);
    s.member = stubMember();
    const late = new Date(endOf(s, SHELTER) + 400 * DAY_MS);
    expect(catchErr(() => donate(s, { campaignId: SHELTER, memberId: 'demo-member', points: 100, idempotencyKey: key(1) }, late)).code).toBe('CAMPAIGN_FUNDED');
    campaignOf(s, ROBOTICS).status = 'pending';
    expect(catchErr(() => donate(s, { campaignId: ROBOTICS, memberId: 'demo-member', points: 100, idempotencyKey: key(2) }, late)).code).toBe('CAMPAIGN_NOT_APPROVED');
  });
});

describe('donate: member balance', () => {
  it('reduces the balance by the points given and re-renders fieldValue', () => {
    const out = give(connectedState(), ROBOTICS, 1400, key(1));
    expect(out.state.member).toEqual(stubMember({ pointsBalance: 11000, fieldValue: '11,000 pts' }));
  });

  it('a member with no pointsBalance can give, and fieldValue is left alone', () => {
    const member = stubMember({ pointsBalance: undefined, fieldValue: 'Member since 2020' });
    const out = give(connectedState(member), ROBOTICS, 100, key(1));
    expect(out.state.member?.fieldValue).toBe('Member since 2020');
    expect(out.state.member?.pointsBalance).toBeUndefined();
    expect(out.campaign.pointsRaised).toBe(5200);
  });

  it('points given equal points added to the campaign: nothing is created or moved elsewhere', () => {
    let s = connectedState();
    const before = s.campaigns.reduce((sum, c) => sum + c.pointsRaised, 0);
    s = give(s, PANTRY, 1000, key(1)).state;
    s = give(s, FRIDGE, 500, key(2)).state;
    s = give(s, ROBOTICS, 1400, key(3)).state;
    const after = s.campaigns.reduce((sum, c) => sum + c.pointsRaised, 0);
    expect(after - before).toBe(2900);
    expect(s.member?.pointsBalance).toBe(12400 - 2900);
    expect(s.donations.reduce((sum, d) => sum + d.points, 0)).toBe(2900);
  });
});

describe('memberWithLedgerBalance', () => {
  it('is the starting balance minus what this member id has given in this ledger', () => {
    const fresh = connectedState();
    expect(memberWithLedgerBalance(fresh, stubMember())).toEqual(stubMember());
    let s = give(fresh, PANTRY, 1000, key(1)).state;
    s = give(s, ROBOTICS, 400, key(2)).state;
    s = give(s, ROBOTICS, 250, key(3), 'someone-else').state; // another member id does not count
    expect(memberWithLedgerBalance(deepFreeze(s), stubMember())).toEqual(stubMember({ pointsBalance: 11000, fieldValue: '11,000 pts' }));
  });

  it('counts the points given, not the points asked for, and never goes below zero', () => {
    const s = seedState(NOW);
    s.member = stubMember();
    campaignOf(s, ROBOTICS).pointsRaised = 11500; // 500 left
    const out = give(s, ROBOTICS, 1400, key(1)); // clamped to 500
    expect(memberWithLedgerBalance(out.state, stubMember()).pointsBalance).toBe(11900);
    expect(memberWithLedgerBalance(out.state, stubMember({ pointsBalance: 100 }))).toMatchObject({ pointsBalance: 0, fieldValue: '0 pts' });
  });

  it('leaves a member without a numeric balance alone', () => {
    const s = give(connectedState(), PANTRY, 1000, key(1)).state;
    const member = stubMember({ pointsBalance: undefined, fieldValue: 'Gold' });
    expect(memberWithLedgerBalance(s, member)).toBe(member);
  });
});
