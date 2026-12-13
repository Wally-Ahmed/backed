import { CAMPAIGN_DAYS } from './types';
import type { Campaign } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Six fictional Greenwich Village campaigns. All names are invented. */
export function seedCampaigns(now: Date): Campaign[] {
  const endsAt = (daysLeft: number): string => new Date(now.getTime() + daysLeft * DAY_MS).toISOString();

  return [
    {
      id: 'christopher-street-pantry',
      title: 'Stock the Christopher Street Pantry for the Holidays',
      category: 'food',
      neighborhood: 'West Village',
      story:
        'The Christopher Street Pantry hands out groceries to about 200 neighbors every week, and the holiday rush empties the shelves by Tuesday. Funds buy holiday grocery bags in bulk from Bleecker Market so every household leaves with a full meal. Bleecker Market adds a match for each new supporter.',
      organizer: { name: 'Marisol Quade', vetted: true },
      payee: 'Bleecker Market',
      paysFor: 'Holiday grocery bags bought in bulk from Bleecker Market',
      goalPoints: 50000,
      pointsRaised: 34300,
      supporterCount: 49,
      endsAt: endsAt(21),
      status: 'approved',
      seeded: true,
      sponsor: {
        name: 'Bleecker Market',
        matchPerSupporterCents: 300,
        matchBudgetCents: 15000,
        matchUsedCents: 14700,
        purchaseOffer: { itemName: '$12 holiday grocery bag', priceCents: 1200, contributionCents: 200, contributedCents: 0 },
      },
    },
    {
      id: 'barrow-street-fridge',
      title: 'Refill the Barrow Street Community Fridge',
      category: 'food',
      neighborhood: 'West Village',
      story:
        'The Barrow Street community fridge is open to anyone, any hour, and it is bare by the weekend. Funds restock fresh produce, eggs and milk from Hudson Greens each week. A sponsor match is available for new supporters.',
      organizer: { name: 'Tobias Renfield', vetted: true },
      payee: 'Hudson Greens',
      paysFor: 'Weekly fresh produce, eggs and milk from Hudson Greens',
      goalPoints: 20000,
      pointsRaised: 8600,
      supporterCount: 17,
      endsAt: endsAt(26),
      status: 'approved',
      seeded: true,
      sponsor: { name: 'Hudson Greens', matchPerSupporterCents: 200, matchBudgetCents: 10000, matchUsedCents: 3400 },
    },
    {
      id: 'perry-robotics-fee',
      title: 'Send the Perry Street Robotics Club to Regionals',
      category: 'school',
      neighborhood: 'West Village',
      story:
        'A student robotics club of twelve built a robot from scratch and qualified for the regional competition. The team needs the entry fee paid to the Eastside Robotics League. Funds go straight to the league, not to any individual.',
      organizer: { name: 'Delphine Okafor-Lind', vetted: true },
      payee: 'Eastside Robotics League',
      paysFor: 'Regional competition entry fee paid to the Eastside Robotics League',
      goalPoints: 12000,
      pointsRaised: 5100,
      supporterCount: 22,
      endsAt: endsAt(18),
      status: 'approved',
      seeded: true,
    },
    {
      id: 'jane-street-winter-showcase',
      title: 'Supplies for the Jane Street Winter Showcase',
      category: 'school',
      neighborhood: 'West Village',
      story:
        'Every December the students of a small Village school stage a winter showcase for the neighborhood. Funds buy stage lighting gels, costume fabric and printed programs from Greenwich Art Supply. A sponsor match is available for new supporters.',
      organizer: { name: 'Anselm Pruitt', vetted: true },
      payee: 'Greenwich Art Supply',
      paysFor: 'Lighting gels, costume fabric and programs from Greenwich Art Supply',
      goalPoints: 15000,
      pointsRaised: 6200,
      supporterCount: 14,
      endsAt: endsAt(24),
      status: 'approved',
      seeded: true,
      sponsor: { name: 'Greenwich Art Supply', matchPerSupporterCents: 250, matchBudgetCents: 12000, matchUsedCents: 3500 },
    },
    {
      id: 'bedford-winter-coats',
      title: 'Winter Coats for Bedford Street Families',
      category: 'humanitarian',
      neighborhood: 'West Village',
      story:
        'Dozens of families near Bedford Street arrive each winter without warm coats. Funds buy children and adult coats at wholesale from Commerce Outerwear Supply, picked up and handed out by the organizer. Every coat is given free.',
      organizer: { name: 'Rosalind Veddar', vetted: true },
      payee: 'Commerce Outerwear Supply',
      paysFor: 'Wholesale winter coats from Commerce Outerwear Supply',
      goalPoints: 30000,
      pointsRaised: 11800,
      supporterCount: 31,
      endsAt: endsAt(28),
      status: 'approved',
      seeded: true,
    },
    {
      id: 'carmine-shelter-meals',
      title: 'Warm Meals for the Carmine Street Shelter',
      category: 'humanitarian',
      neighborhood: 'West Village',
      story:
        'The Carmine Street shelter needed hot dinners for forty residents over the first cold weeks of the season. The campaign reached its goal and the meals were bought from Sullivan Kitchen. Thank you to every supporter.',
      organizer: { name: 'Gideon Marchetti-Hale', vetted: true },
      payee: 'Sullivan Kitchen',
      paysFor: 'Hot dinners for forty residents from Sullivan Kitchen',
      goalPoints: 25000,
      pointsRaised: 25000,
      supporterCount: 63,
      endsAt: endsAt(CAMPAIGN_DAYS - 12),
      status: 'funded',
      seeded: true,
      fundsUsedNote: 'Funds used: 40 hot dinners for 14 nights from Sullivan Kitchen, delivered to the shelter (demo proof line).',
    },
  ];
}
