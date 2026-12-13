import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Campaign, Category } from '../../shared/types';
import PageShell from '../components/PageShell';
import ProgressBar from '../components/ProgressBar';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { useDemo } from '../lib/demo-context';
import { CATEGORY_LABELS, CATEGORY_SHORT, STATUS_LABELS, daysLeftLabel, formatNumber, hasMatchAvailable } from '../lib/format';
import './Discover.css';

type Filter = 'all' | Category;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'food', label: CATEGORY_LABELS.food },
  { value: 'school', label: CATEGORY_LABELS.school },
  { value: 'humanitarian', label: CATEGORY_LABELS.humanitarian },
];

function CampaignCard({ c }: { c: Campaign }) {
  const funded = c.status === 'funded';
  const match = hasMatchAvailable(c);
  return (
    <li className={`bk-ccard bk-cat-${c.category}${funded ? ' is-funded' : ''}`}>
      <Link to={`/campaign/${encodeURIComponent(c.id)}`} className="bk-ccard-link">
        <div className="bk-ccard-top">
          <span className="bk-ccard-cat">{CATEGORY_SHORT[c.category]}</span>
          {funded ? <Badge tone="gold">Funded</Badge> : match ? <Badge tone="gold">Match available</Badge> : null}
        </div>
        <h3 className="bk-ccard-title">{c.title}</h3>
        <p className="bk-ccard-place">{c.neighborhood}</p>
        <ProgressBar
          value={c.pointsRaised}
          max={c.goalPoints}
          label={`${c.title}: points raised`}
          valueText={`${formatNumber(c.pointsRaised)} pts`}
          maxText={`of ${formatNumber(c.goalPoints)}`}
          tone={funded ? 'gold' : 'forest'}
        />
        {funded && c.fundsUsedNote ? (
          <p className="bk-ccard-note">{c.fundsUsedNote}</p>
        ) : (
          <p className="bk-ccard-meta">
            <span>
              <strong>{formatNumber(c.supporterCount)}</strong> {c.supporterCount === 1 ? 'supporter' : 'supporters'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{daysLeftLabel(c.endsAt)}</span>
          </p>
        )}
        <span className="bk-ccard-cta" aria-hidden="true">
          {funded ? 'See where it went' : 'Back this campaign'} →
        </span>
      </Link>
    </li>
  );
}

export default function Discover() {
  const { campaigns, mine: pendingMine, member, loading, error, refresh } = useDemo();
  const [filter, setFilter] = useState<Filter>('all');
  // The server's `mine` only lists campaigns still in review. Keep the member's approved (and funded) ones too.
  const mine = useMemo(() => {
    const seen = new Set(pendingMine.map((c) => c.id));
    const live = member ? campaigns.filter((c) => c.createdByMemberId === member.id && !seen.has(c.id)) : [];
    return [...pendingMine, ...live];
  }, [pendingMine, campaigns, member]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const shown = useMemo(() => {
    const list = filter === 'all' ? campaigns : campaigns.filter((c) => c.category === filter);
    // Live campaigns first, funded ones last.
    return [...list].sort((a, b) => Number(a.status === 'funded') - Number(b.status === 'funded'));
  }, [campaigns, filter]);

  const firstLoad = loading && campaigns.length === 0 && !error;

  return (
    <PageShell>
      <section className="bk-hero" aria-labelledby="bk-hero-title">
        <div className="bk-hero-copy">
          <p className="bk-eyebrow">Crowdfunding for your own block, paid in Bilt Points</p>
          <h1 id="bk-hero-title" className="bk-hero-title">
            Your neighborhood.
            <br />
            <em>Your impact.</em>
          </h1>
          <p className="bk-hero-lede">
            Back small, vetted campaigns near you with your points. Every new neighbor who joins unlocks a dollar match from a local sponsor.
          </p>
          <div className="bk-hero-actions">
            <Link to="/start" className="bk-btn bk-btn-gold">
              Start a campaign
            </Link>
            <a href="#bk-campaigns" className="bk-hero-browse">
              Browse campaigns ↓
            </a>
          </div>
        </div>
        <ol className="bk-how" aria-label="How Backed works">
          <li>
            <span className="bk-how-k">You back</span>
            <span className="bk-how-v">Give points to a campaign on your block.</span>
          </li>
          <li>
            <span className="bk-how-k">A sponsor matches</span>
            <span className="bk-how-v">A local business adds a fixed dollar match for each new supporter, up to its cap.</span>
          </li>
          <li>
            <span className="bk-how-k">It gets funded</span>
            <span className="bk-how-v">The money goes to the named payee, and the organizer shows what it bought.</span>
          </li>
        </ol>
      </section>

      {mine.length > 0 ? (
        <section className="bk-mine" aria-labelledby="bk-mine-title">
          <h2 id="bk-mine-title" className="bk-section-title">
            Your campaigns
          </h2>
          <ul className="bk-mine-list">
            {mine.map((c) => (
              <li key={c.id}>
                <Link to={`/campaign/${encodeURIComponent(c.id)}`} className="bk-mine-item">
                  <span className="bk-mine-name">{c.title}</span>
                  <Badge tone={c.status === 'rejected' ? 'danger' : c.status === 'changes_requested' ? 'gold' : 'green'}>
                    {c.status === 'approved' ? 'Approved' : STATUS_LABELS[c.status]}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="bk-campaigns" className="bk-browse" aria-labelledby="bk-browse-title">
        <div className="bk-browse-head">
          <h2 id="bk-browse-title" className="bk-section-title">
            Campaigns near you
          </h2>
          <div className="bk-chips" role="group" aria-label="Filter by category">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`bk-chip${filter === f.value ? ' is-active' : ''}`}
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {error && campaigns.length === 0 ? (
          <div className="bk-state bk-state-error" role="alert">
            <h3>Campaigns could not load</h3>
            <p>{error}</p>
            <Button variant="ghost" onClick={() => void refresh()} disabled={loading}>
              {loading ? 'Trying again…' : 'Try again'}
            </Button>
          </div>
        ) : firstLoad ? (
          <ul className="bk-grid" aria-busy="true" aria-label="Loading campaigns">
            {[0, 1, 2].map((i) => (
              <li key={i} className="bk-ccard bk-skeleton" />
            ))}
          </ul>
        ) : shown.length === 0 ? (
          <div className="bk-state">
            <h3>No campaigns in this category yet</h3>
            <p>Know a pantry, school or shelter that needs a hand? Start the first one.</p>
            <Link to="/start" className="bk-btn bk-btn-ghost">
              Start a campaign
            </Link>
          </div>
        ) : (
          <ul className="bk-grid">
            {shown.map((c) => (
              <CampaignCard key={c.id} c={c} />
            ))}
          </ul>
        )}
        {error && campaigns.length > 0 ? (
          <p className="bk-inline-error" role="status">
            Showing the last loaded list. Refresh failed: {error}
          </p>
        ) : null}
      </section>

      <footer className="bk-foot">Fictional campaigns, organizers and sponsors. Seeded demo ledger.</footer>
    </PageShell>
  );
}
