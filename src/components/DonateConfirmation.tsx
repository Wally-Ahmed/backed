import type { DonateResponse } from '../../shared/types';
import { formatDollars, formatNumber, ordinal } from '../lib/format';
import { LIVE_LEDGER_NOTE, SIMULATED_TAG } from '../lib/signin-notes';

function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/**
 * A points amount as shown to the member, e.g. "100 points". For a member
 * signed in with a real Bilt account it reads "100 points (simulated)": the
 * demo ledger never touches the real balance, so the amount must not look real.
 */
export function pointsLabel(points: number, live: boolean): string {
  return live ? `${formatNumber(points)} points ${SIMULATED_TAG}` : `${formatNumber(points)} points`;
}

export interface DonateConfirmationProps {
  res: DonateResponse;
  sponsorName: string | null;
  paysFor: string;
  /** True when the gift was made by a member signed in with a real Bilt account. */
  live: boolean;
  onAgain(): void;
}

/** What the member sees right after giving points. */
export default function DonateConfirmation({ res, sponsorName, paysFor, live, onAgain }: DonateConfirmationProps) {
  const { match, donation, campaign } = res;
  const unlocked = match.unlockedCents > 0;
  const sponsor = campaign.sponsor;
  const name = sponsor?.name ?? sponsorName ?? 'The sponsor';

  return (
    <div className={`bk-confirm${unlocked ? ' is-unlocked' : ''}`} role="status" aria-live="polite">
      {unlocked ? (
        <>
          <div className="bk-seal" aria-hidden="true">
            <span className="bk-seal-amt">+{formatDollars(match.unlockedCents)}</span>
            <span className="bk-seal-cap">unlocked</span>
          </div>
          <p className="bk-confirm-head">You’re the {ordinal(match.supporterNumber)} neighbor.</p>
          <p className="bk-confirm-line">
            You unlocked <strong>{formatDollars(match.unlockedCents)}</strong> from {name}.
          </p>
          {match.budgetExhausted && sponsor ? (
            <p className="bk-confirm-line bk-confirm-gold">The full {formatDollars(sponsor.matchBudgetCents)} match is unlocked.</p>
          ) : null}
        </>
      ) : match.newSupporter ? (
        <>
          <p className="bk-confirm-head">Thank you, {ordinal(match.supporterNumber)} neighbor.</p>
          <p className="bk-confirm-line">
            {sponsor || sponsorName
              ? `${name}’s match budget was already fully used, so this gift has no sponsor match.`
              : 'This campaign has no sponsor match.'}
          </p>
        </>
      ) : (
        <>
          <p className="bk-confirm-head">Thanks for backing this again.</p>
        </>
      )}
      <p className="bk-impact">
        <span>Your impact</span>
        {pointsLabel(donation.points, live)} toward {lowerFirst(paysFor)}.
      </p>
      {live ? <p className="bk-fineprint bk-live-note">{LIVE_LEDGER_NOTE}</p> : null}
      {campaign.status === 'funded' ? <p className="bk-confirm-line bk-confirm-gold">This gift completed the goal. The campaign is funded.</p> : null}
      {campaign.status === 'approved' ? (
        <button type="button" className="bk-linkbtn" onClick={onAgain}>
          Give again
        </button>
      ) : null}
    </div>
  );
}
