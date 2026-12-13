import { describe, expect, it } from 'vitest';
import { createCampaign } from '../../netlify/functions/_lib/core/index';
import { connectedState, NOW, stubMember } from './helpers';

const INPUT = {
  title: 'Books for the Grove Street Reading Room',
  category: 'school',
  neighborhood: 'West Village',
  goalPoints: 8000,
  paysFor: 'Forty picture books from a local bookshop',
  payee: 'Hudson Street Books',
};

describe('createCampaign organizer name', () => {
  it('shows a fixed name for a live member, never the member field value', () => {
    const live = stubMember({ mode: 'live', fieldLabel: 'Points balance', fieldValue: '98,765 pts' });
    const { campaign } = createCampaign(connectedState(live), INPUT, live, NOW);
    expect(campaign.organizer.name).toBe('Bilt member');
    expect(JSON.stringify(campaign)).not.toContain('98,765');
  });

  it('keeps "Demo member" for a stub member', () => {
    const { campaign } = createCampaign(connectedState(), INPUT, stubMember(), NOW);
    expect(campaign.organizer.name).toBe('Demo member');
  });
});
