import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageShell from '../components/PageShell';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import { ApiClientError, getReviewQueue, postReview } from '../lib/api';
import { useDemo } from '../lib/demo-context';
import { GOAL_CAP_POINTS, REVIEW_CHECKLIST } from '../../shared/types';
import type { Campaign, CampaignStatus, ReviewChecklistKey, ReviewDecision } from '../../shared/types';
import { categoryLabel, isAllowedCategory } from './StartCampaign.categories';
import './demo/l4-shared.css';
import './ReviewQueue.css';

const CHECKLIST_LABELS: Record<ReviewChecklistKey, string> = {
  organizer_verified: 'Organizer verified (signed in with Bilt)',
  category_allowed: 'Category allowed',
  goal_under_cap: 'Goal under the 50,000-point cap',
  clear_pays_for: 'Clear what the money pays for',
  payee_named: 'The payee is named (a grocer, a vendor, a school)',
  no_personal_data: 'No personal data of others',
};

const STATUS_LABELS: Record<CampaignStatus, string> = {
  pending: 'Pending review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  rejected: 'Rejected',
  funded: 'Funded',
};

/** What the data itself can show for three of the checks. Hints only: the reviewer still ticks every box. */
function dataHint(key: ReviewChecklistKey, c: Campaign): { ok: boolean; text: string } | null {
  if (key === 'organizer_verified') {
    const ok = Boolean(c.createdByMemberId || c.organizer?.name);
    return { ok, text: ok ? 'Data shows a signed-in organizer' : 'No organizer on record' };
  }
  if (key === 'category_allowed') {
    const ok = isAllowedCategory(c.category);
    return { ok, text: ok ? 'Data shows an allowed category' : 'Category is not one of the three' };
  }
  if (key === 'goal_under_cap') {
    const ok = Number.isFinite(c.goalPoints) && c.goalPoints >= 1 && c.goalPoints <= GOAL_CAP_POINTS;
    return { ok, text: ok ? 'Data shows the goal within the cap' : 'Goal is outside 1 to 50,000 points' };
  }
  return null;
}

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === 'NETWORK_ERROR') return 'Could not reach the server. Check the connection and try again.';
    const extra = err.fields ? Object.values(err.fields).join(' ') : '';
    return extra ? `${err.message} ${extra}` : err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

const emptyChecklist = (): Record<ReviewChecklistKey, boolean> =>
  Object.fromEntries(REVIEW_CHECKLIST.map((k) => [k, false])) as Record<ReviewChecklistKey, boolean>;

type Outcome = { kind: 'approved' | 'changes' | 'rejected'; campaign: Campaign };

function ReviewItem({ campaign, onDone }: { campaign: Campaign; onDone(o: Outcome): void }) {
  const [checks, setChecks] = useState<Record<ReviewChecklistKey, boolean>>(emptyChecklist);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReviewDecision['decision'] | null>(null);

  const allTicked = REVIEW_CHECKLIST.every((k) => checks[k]);
  const idBase = `bk-review-${campaign.id}`;

  async function decide(decision: ReviewDecision['decision']) {
    setError(null);
    setNoteError(null);
    if (decision === 'request_changes' && !note.trim()) {
      setNoteError('Add a note saying what needs to change.');
      return;
    }
    if (decision === 'approve' && !allTicked) return;
    setBusy(decision);
    try {
      const { campaign: updated } = await postReview({
        campaignId: campaign.id,
        decision,
        ...(note.trim() ? { note: note.trim() } : {}),
        checklist: { ...checks },
      });
      onDone({ kind: decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'changes', campaign: updated });
    } catch (err) {
      setError(messageOf(err));
      setBusy(null);
    }
  }

  return (
    <Card className="bk-review-item">
      <div className="bk-review-head">
        <Badge tone={campaign.status === 'changes_requested' ? 'danger' : 'gold'}>{STATUS_LABELS[campaign.status] ?? campaign.status}</Badge>
        <h2>{campaign.title}</h2>
      </div>
      <dl className="bk-l4-dl">
        <div>
          <dt>Category</dt>
          <dd>{categoryLabel(campaign.category)}</dd>
        </div>
        <div>
          <dt>Neighborhood</dt>
          <dd>{campaign.neighborhood}</dd>
        </div>
        <div>
          <dt>Goal</dt>
          <dd>{campaign.goalPoints.toLocaleString()} points</dd>
        </div>
        <div>
          <dt>Organizer</dt>
          <dd>{campaign.organizer?.name || 'Not recorded'}</dd>
        </div>
        <div className="bk-l4-wide">
          <dt>What the money pays for</dt>
          <dd>{campaign.paysFor}</dd>
        </div>
        <div className="bk-l4-wide">
          <dt>Payee</dt>
          <dd>{campaign.payee}</dd>
        </div>
        <div className="bk-l4-wide">
          <dt>Story</dt>
          <dd>{campaign.story || <span className="bk-l4-muted">None given</span>}</dd>
        </div>
        {campaign.reviewNote ? (
          <div className="bk-l4-wide">
            <dt>Earlier review note</dt>
            <dd>{campaign.reviewNote}</dd>
          </div>
        ) : null}
      </dl>

      <fieldset className="bk-review-checklist">
        <legend>Review checklist</legend>
        {REVIEW_CHECKLIST.map((key) => {
          const hint = dataHint(key, campaign);
          const id = `${idBase}-${key}`;
          return (
            <div className="bk-review-check" key={key}>
              <input
                type="checkbox"
                id={id}
                checked={checks[key]}
                onChange={(e) => setChecks((c) => ({ ...c, [key]: e.target.checked }))}
                aria-describedby={hint ? `${id}-hint` : undefined}
              />
              <label htmlFor={id}>
                <span>{CHECKLIST_LABELS[key]}</span>
                {hint ? (
                  <span id={`${id}-hint`} className={`bk-review-hint ${hint.ok ? 'bk-review-hint-ok' : 'bk-review-hint-bad'}`}>
                    {hint.text}
                  </span>
                ) : null}
              </label>
            </div>
          );
        })}
      </fieldset>

      <div className="bk-field">
        <label className="bk-field-label" htmlFor={`${idBase}-note`}>
          Note to the organizer (needed to request changes)
        </label>
        <textarea
          id={`${idBase}-note`}
          className="bk-input"
          rows={3}
          maxLength={300}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (noteError) setNoteError(null);
          }}
          aria-invalid={!!noteError}
          aria-describedby={noteError ? `${idBase}-note-error` : undefined}
        />
        {noteError ? (
          <span id={`${idBase}-note-error`} className="bk-field-error" role="alert">
            {noteError}
          </span>
        ) : null}
      </div>

      {error ? (
        <div className="bk-l4-alert" role="alert">
          <p>{error}</p>
        </div>
      ) : null}

      <div className="bk-l4-actions bk-review-actions">
        <Button onClick={() => decide('approve')} disabled={!allTicked || busy !== null} aria-describedby={`${idBase}-approve-hint`}>
          {busy === 'approve' ? 'Approving…' : 'Approve'}
        </Button>
        <Button variant="ghost" onClick={() => decide('request_changes')} disabled={busy !== null}>
          {busy === 'request_changes' ? 'Sending…' : 'Request changes'}
        </Button>
        <Button variant="ghost" className="bk-review-reject" onClick={() => decide('reject')} disabled={busy !== null}>
          {busy === 'reject' ? 'Rejecting…' : 'Reject'}
        </Button>
      </div>
      {!allTicked ? (
        <p id={`${idBase}-approve-hint`} className="bk-l4-muted bk-review-approve-hint">
          Approve unlocks when all six checks are ticked.
        </p>
      ) : (
        <span id={`${idBase}-approve-hint`} hidden />
      )}
    </Card>
  );
}

function OutcomeBanner({ outcome, onClose }: { outcome: Outcome; onClose(): void }) {
  const c = outcome.campaign;
  return (
    <div className={`bk-review-outcome ${outcome.kind === 'approved' ? 'bk-review-outcome-ok' : ''}`} role="status" aria-live="polite">
      {outcome.kind === 'approved' ? (
        <>
          <p>
            <strong>Approved and published to Discover</strong>: {c.title}
          </p>
          <div className="bk-l4-actions">
            <Link className="bk-l4-link" to={`/campaign/${encodeURIComponent(c.id)}`}>
              View the campaign
            </Link>
            <Link className="bk-l4-link" to="/">
              Go to Discover
            </Link>
          </div>
        </>
      ) : outcome.kind === 'changes' ? (
        <p>
          <strong>Changes requested</strong>: {c.title}. It stays in the queue until the organizer updates it.
        </p>
      ) : (
        <p>
          <strong>Rejected</strong>: {c.title}. It will not go live.
        </p>
      )}
      <button type="button" className="bk-review-dismiss" onClick={onClose}>
        Dismiss
      </button>
    </div>
  );
}

export default function ReviewQueue() {
  const { refresh } = useDemo();
  const [queue, setQueue] = useState<Campaign[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { queue: q } = await getReviewQueue();
      setQueue(q ?? []);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleDone(o: Outcome) {
    setOutcome(o);
    void load();
    void refresh();
  }

  return (
    <PageShell>
      <div className="bk-l4-page bk-review">
        <div className="bk-review-title">
          <h1>Reviewer view</h1>
          <Badge tone="gold">Demo toggle, not real roles.</Badge>
        </div>
        <p className="bk-l4-lede">Every campaign is checked by hand before it goes live on Discover.</p>

        {outcome ? <OutcomeBanner outcome={outcome} onClose={() => setOutcome(null)} /> : null}

        {error ? (
          <div className="bk-l4-alert" role="alert">
            <p>Could not load the review queue: {error}</p>
            <p>
              <button type="button" className="bk-review-dismiss" onClick={() => void load()}>
                Try again
              </button>
            </p>
          </div>
        ) : null}

        {loading && queue === null ? (
          <p className="bk-l4-loading" role="status">
            Loading the queue…
          </p>
        ) : null}

        {queue !== null && queue.length === 0 && !error ? (
          <Card className="bk-review-empty">
            <p>Nothing to review. Start a campaign to see it here.</p>
            <Link className="bk-l4-link" to="/start">
              Start a campaign
            </Link>
          </Card>
        ) : null}

        {queue && queue.length > 0 ? (
          <div className="bk-l4-stack">
            {queue.map((c) => (
              <ReviewItem key={`${c.id}-${c.status}-${c.reviewNote ?? ''}`} campaign={c} onDone={handleDone} />
            ))}
          </div>
        ) : null}
      </div>
    </PageShell>
  );
}
