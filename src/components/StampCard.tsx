import type { Sponsor } from '../../shared/types';
import { formatDollars } from '../lib/format';

export interface StampCardProps {
  sponsor: Sponsor;
  /** Slot index (0-based) to animate as freshly stamped. */
  freshIndex?: number | null;
}

const MAX_SLOTS = 60;

/**
 * The sponsor's match as a shop loyalty card: one slot per new supporter the
 * match budget covers, stamped as neighbors join. Falls back to nothing when the
 * budget does not divide into a sensible number of slots (caller shows the bar).
 */
export default function StampCard({ sponsor, freshIndex = null }: StampCardProps) {
  const per = sponsor.matchPerSupporterCents;
  if (per <= 0) return null;
  const total = Math.floor(sponsor.matchBudgetCents / per);
  if (total < 1 || total > MAX_SLOTS) return null;
  const filled = Math.min(total, Math.floor(sponsor.matchUsedCents / per));
  const left = total - filled;

  return (
    <figure className="bk-stamps" aria-label={`${sponsor.name} match card: ${filled} of ${total} supporter matches used`}>
      <div className="bk-stamps-head" aria-hidden="true">
        <span className="bk-stamps-shop">{sponsor.name}</span>
        <span className="bk-stamps-rule">{formatDollars(per)} per new neighbor</span>
      </div>
      <ol className="bk-stamps-grid" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => {
          const on = i < filled;
          const fresh = on && freshIndex === i;
          return (
            <li key={i} className={['bk-stamp', on ? 'is-on' : '', fresh ? 'is-fresh' : ''].filter(Boolean).join(' ')}>
              {on ? <span className="bk-stamp-mark">{formatDollars(per)}</span> : null}
            </li>
          );
        })}
      </ol>
      <figcaption className="bk-stamps-foot">
        {left > 0 ? (
          <>
            <strong>{left}</strong> {left === 1 ? 'match' : 'matches'} left for new supporters
          </>
        ) : (
          <>Every match on this card is unlocked</>
        )}
      </figcaption>
    </figure>
  );
}
