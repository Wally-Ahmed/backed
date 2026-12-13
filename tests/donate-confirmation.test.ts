// Render tests (react-dom/server, no browser, no jsdom) for the gift
// confirmation of a live member, plus the pure note choice in PageShell.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { seedCampaigns } from '../shared/seed';
import type { BiltInfo, DonateResponse, MatchResult } from '../shared/types';
import DonateConfirmation, { pointsLabel } from '../src/components/DonateConfirmation';
import { connectNoteFor } from '../src/components/PageShell';
import { LIVE_CONNECT_NOTE, LIVE_LEDGER_NOTE, SIMULATED_TAG, STUB_CONNECT_NOTE } from '../src/lib/signin-notes';

const PAYS_FOR = 'Groceries for the holiday pantry';
const LOWER_PAYS_FOR = 'groceries for the holiday pantry';

const campaign = seedCampaigns(new Date('2026-12-13T12:00:00Z'))[0];

function response(match: MatchResult, points = 100): DonateResponse {
  return {
    campaign,
    donation: {
      id: 'donation-test-0001',
      campaignId: campaign.id,
      memberId: 'bilt-member',
      points,
      newSupporter: match.newSupporter,
      matchCents: match.unlockedCents,
      idempotencyKey: 'confirmation-test-0001',
      createdAt: '2026-12-13T12:00:00.000Z',
    },
    match,
    member: { id: 'bilt-member', mode: 'live', fieldLabel: 'Bilt account', fieldValue: 'Signed in' },
  };
}

const BRANCHES: [string, MatchResult][] = [
  ['a match is unlocked', { unlockedCents: 300, newSupporter: true, supporterNumber: 50, budgetExhausted: false }],
  ['a new supporter gets no match', { unlockedCents: 0, newSupporter: true, supporterNumber: 50, budgetExhausted: false }],
  ['a repeat gift', { unlockedCents: 0, newSupporter: false, supporterNumber: 12, budgetExhausted: false }],
];

function render(res: DonateResponse, live: boolean): string {
  return renderToStaticMarkup(createElement(DonateConfirmation, { res, sponsorName: campaign.sponsor?.name ?? null, paysFor: PAYS_FOR, live, onAgain: () => undefined }));
}

/** The text of the elements whose class list contains `cls`, with markup removed and HTML entities decoded. */
function textOf(html: string, tag: string, cls: string): string[] {
  const found = [...html.matchAll(new RegExp(`<${tag}[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))];
  return found.map((m) => decode(m[1].replace(/<[^>]+>/g, '')));
}

function decode(text: string): string {
  return text
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

describe('pointsLabel', () => {
  it('tags a live member’s amount as simulated and leaves a stub member’s alone', () => {
    expect(SIMULATED_TAG).toBe('(simulated)');
    expect(pointsLabel(1000, true)).toBe('1,000 points (simulated)');
    expect(pointsLabel(1000, false)).toBe('1,000 points');
    expect(pointsLabel(100, true)).toBe('100 points (simulated)');
    expect(pointsLabel(100, false)).toBe('100 points');
  });
});

describe('DonateConfirmation for a live member', () => {
  for (const [name, match] of BRANCHES) {
    it(`shows the ledger note and the simulated tag when ${name}`, () => {
      const html = render(response(match), true);
      // The note is in its own element, word for word (the apostrophe may be HTML-escaped in the markup).
      const notes = textOf(html, 'p', 'bk-live-note');
      expect(notes).toEqual([LIVE_LEDGER_NOTE]);
      expect(decode(html)).toContain(LIVE_LEDGER_NOTE);
      expect(LIVE_LEDGER_NOTE).toContain('simulated');
      // The impact line carries the tag.
      const impact = textOf(html, 'p', 'bk-impact');
      expect(impact).toHaveLength(1);
      expect(impact[0]).toBe(`Your impact100 points (simulated) toward ${LOWER_PAYS_FOR}.`);
      expect(decode(html)).toContain(`100 points (simulated) toward ${LOWER_PAYS_FOR}.`);
    });
  }

  it('formats a large gift with a separator and still tags it', () => {
    const html = render(response(BRANCHES[1][1], 1400), true);
    expect(textOf(html, 'p', 'bk-impact')[0]).toBe(`Your impact1,400 points (simulated) toward ${LOWER_PAYS_FOR}.`);
  });
});

describe('DonateConfirmation for a stub member', () => {
  for (const [name, match] of BRANCHES) {
    it(`shows no ledger note and no simulated tag when ${name}`, () => {
      const html = render(response(match), false);
      expect(textOf(html, 'p', 'bk-live-note')).toEqual([]);
      expect(html).not.toContain('bk-live-note');
      expect(decode(html)).not.toContain(LIVE_LEDGER_NOTE);
      expect(html).not.toContain('(simulated)');
      expect(html.toLowerCase()).not.toContain('simulated');
      const impact = textOf(html, 'p', 'bk-impact');
      expect(impact).toEqual([`Your impact100 points toward ${LOWER_PAYS_FOR}.`]);
    });
  }
});

describe('connectNoteFor', () => {
  const info = (signIn?: BiltInfo['signIn']): BiltInfo => ({ mode: 'stub', label: 'Bilt: demo stub, not connected to Bilt', ...(signIn ? { signIn } : {}) });

  it('shows nothing until the sign-in kind is known, so the stub wording never flashes', () => {
    expect(connectNoteFor({ loaded: false, info: null })).toBeNull();
    // Even a value that is already there is not shown before `loaded`.
    expect(connectNoteFor({ loaded: false, info: info('live') })).toBeNull();
  });

  it('gives the live wording for a live sign-in', () => {
    expect(connectNoteFor({ loaded: true, info: info('live') })).toBe(LIVE_CONNECT_NOTE);
  });

  it('gives the stub wording for a stub sign-in, a missing signIn, or an answer that could not be read', () => {
    expect(connectNoteFor({ loaded: true, info: info('stub') })).toBe(STUB_CONNECT_NOTE);
    expect(connectNoteFor({ loaded: true, info: info() })).toBe(STUB_CONNECT_NOTE);
    expect(connectNoteFor({ loaded: true, info: null })).toBe(STUB_CONNECT_NOTE);
  });
});
