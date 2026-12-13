import { describe, expect, it } from 'vitest';
import { seedCampaigns } from '../shared/seed';
import { GOAL_CAP_POINTS } from '../shared/types';

describe('seed', () => {
  const campaigns = seedCampaigns(new Date('2026-12-13T12:00:00Z'));

  it('returns six campaigns', () => {
    expect(campaigns).toHaveLength(6);
  });

  it('campaign 1 has the exact pantry numbers', () => {
    const c = campaigns[0];
    expect(c.id).toBe('christopher-street-pantry');
    expect(c.title).toBe('Stock the Christopher Street Pantry for the Holidays');
    expect(c.category).toBe('food');
    expect(c.goalPoints).toBe(50000);
    expect(c.pointsRaised).toBe(34300);
    expect(c.supporterCount).toBe(49);
    expect(c.organizer.vetted).toBe(true);
    expect(c.payee).toBe('Bleecker Market');
    expect(c.status).toBe('approved');
    expect(c.sponsor).toEqual({
      name: 'Bleecker Market',
      matchPerSupporterCents: 300,
      matchBudgetCents: 15000,
      matchUsedCents: 14700,
      purchaseOffer: { itemName: '$12 holiday grocery bag', priceCents: 1200, contributionCents: 200, contributedCents: 0 },
    });
  });

  it('every goal is at most the cap and funded campaign is complete', () => {
    for (const c of campaigns) expect(c.goalPoints).toBeLessThanOrEqual(GOAL_CAP_POINTS);
    const funded = campaigns[5];
    expect(funded.status).toBe('funded');
    expect(funded.pointsRaised).toBe(funded.goalPoints);
    expect(funded.fundsUsedNote).toBeTruthy();
  });

  it('campaigns 2 and 4 have unused sponsor budget; others approved under goal', () => {
    for (const i of [1, 3]) {
      const s = campaigns[i].sponsor!;
      expect(s.matchUsedCents).toBeLessThan(s.matchBudgetCents);
    }
    for (const i of [0, 1, 2, 3, 4]) {
      expect(campaigns[i].status).toBe('approved');
      expect(campaigns[i].pointsRaised).toBeLessThan(campaigns[i].goalPoints);
    }
  });
});
