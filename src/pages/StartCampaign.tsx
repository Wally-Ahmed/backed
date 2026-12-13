import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import PageShell, { LIVE_CONNECT_NOTE, LIVE_LEDGER_NOTE, LIVE_NO_FIELD_NOTE, liveMemberHasNoField, STUB_CONNECT_NOTE, useLiveSignIn } from '../components/PageShell';
import Card from '../components/Card';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Field from '../components/Field';
import { ApiClientError, biltOAuthStart, createCampaign } from '../lib/api';
import { useDemo } from '../lib/demo-context';
import { CAMPAIGN_DAYS, GOAL_CAP_POINTS } from '../../shared/types';
import type { Campaign, Category, CreateCampaignInput, PublicMember } from '../../shared/types';
import { CATEGORY_HINT, CATEGORY_OPTIONS, categoryLabel } from './StartCampaign.categories';
import './demo/l4-shared.css';
import './StartCampaign.css';

type FormState = {
  title: string;
  category: Category;
  neighborhood: string;
  goalPoints: string;
  paysFor: string;
  payee: string;
  story: string;
};

const EMPTY: FormState = {
  title: '',
  category: 'food',
  neighborhood: 'Greenwich Village',
  goalPoints: '',
  paysFor: '',
  payee: '',
  story: '',
};

type FieldName = keyof FormState;

const CONNECTED_NOTICE = 'Connected as Demo member. You can start a campaign now.';
const LIVE_CONNECTED_NOTICE = 'Signed in with Bilt. You can start a campaign now.';

function memberName(m: PublicMember): string {
  return m.mode === 'stub' ? 'Demo member' : 'Connected Bilt member';
}

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === 'NETWORK_ERROR') return 'Could not reach the server. Check the connection and try again.';
    return err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

/** Client-side checks; the server re-checks and its field errors win. */
function localErrors(f: FormState): Partial<Record<FieldName, string>> {
  const e: Partial<Record<FieldName, string>> = {};
  if (!f.title.trim()) e.title = 'Give the campaign a title.';
  if (!f.neighborhood.trim()) e.neighborhood = 'Name the neighborhood.';
  const goal = Number(f.goalPoints);
  if (!f.goalPoints.trim()) e.goalPoints = 'Set a goal in points.';
  else if (!Number.isInteger(goal) || goal < 1) e.goalPoints = 'The goal must be a whole number of at least 1 point.';
  else if (goal > GOAL_CAP_POINTS) e.goalPoints = 'Campaigns are capped at 50,000 points';
  if (!f.paysFor.trim()) e.paysFor = 'Say what the money pays for.';
  if (!f.payee.trim()) e.payee = 'Name the payee.';
  return e;
}

function ConnectPrompt() {
  const liveSignIn = useLiveSignIn();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const { url } = await biltOAuthStart('/start');
      window.location.assign(url);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <Card className="bk-start-connect">
      <h2>Connect your Bilt account to start a campaign</h2>
      <p className="bk-l4-muted">Only a connected Bilt member can organize a campaign. Supporters see who the organizer is.</p>
      {error ? (
        <div className="bk-l4-alert" role="alert">
          <p>{error}</p>
        </div>
      ) : null}
      <div className="bk-l4-actions">
        <Button onClick={connect} disabled={busy}>
          {busy ? 'Connecting…' : 'Connect your Bilt account'}
        </Button>
      </div>
      <p className="bk-l4-muted">{liveSignIn ? LIVE_CONNECT_NOTE : STUB_CONNECT_NOTE}</p>
    </Card>
  );
}

function Confirmation({ campaign, onAnother }: { campaign: Campaign; onAnother(): void }) {
  return (
    <Card className="bk-start-done" aria-live="polite">
      <div className="bk-start-done-head">
        <Badge tone="gold">Pending review</Badge>
        <h2>{campaign.title}</h2>
      </div>
      <p>Your campaign was sent for review. It goes live on Discover once a reviewer approves it, and then runs for {CAMPAIGN_DAYS} days.</p>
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
          <dt>Payee</dt>
          <dd>{campaign.payee}</dd>
        </div>
        <div className="bk-l4-wide">
          <dt>What the money pays for</dt>
          <dd>{campaign.paysFor}</dd>
        </div>
        {campaign.story ? (
          <div className="bk-l4-wide">
            <dt>Story</dt>
            <dd>{campaign.story}</dd>
          </div>
        ) : null}
      </dl>
      <div className="bk-l4-actions">
        <Link to="/review" className="bk-l4-link">
          Open the Reviewer view
        </Link>
        <Button variant="ghost" onClick={onAnother}>
          Start another campaign
        </Button>
      </div>
    </Card>
  );
}

export default function StartCampaign() {
  const { member, loading, error: loadError, refresh } = useDemo();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [attempted, setAttempted] = useState(false);
  const [serverFields, setServerFields] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<Campaign | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const handledReturn = useRef(false);

  // After the sign-in round trip the callback lands here with ?bilt=connected or ?bilt=error&reason=.
  // Read it once (StrictMode-safe), show a notice, reload the member and strip the param, like the campaign page.
  useEffect(() => {
    if (handledReturn.current) return;
    handledReturn.current = true;
    const params = new URLSearchParams(window.location.search);
    const bilt = params.get('bilt');
    if (!bilt) return;
    const reason = params.get('reason');
    params.delete('bilt');
    params.delete('reason');
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
    if (bilt === 'connected') setNotice({ ok: true, text: CONNECTED_NOTICE });
    else setNotice({ ok: false, text: `Sign-in did not finish${reason ? ` (${reason})` : ''}. Try connecting again.` });
    void refresh();
  }, [refresh]);

  const local = localErrors(form);
  const goalNum = Number(form.goalPoints);
  const overCap = form.goalPoints.trim() !== '' && Number.isFinite(goalNum) && goalNum > GOAL_CAP_POINTS;

  function errorFor(name: FieldName): string | undefined {
    if (serverFields[name]) return serverFields[name];
    if (name === 'goalPoints' && overCap) return 'Campaigns are capped at 50,000 points';
    if (attempted || touched[name]) return local[name];
    return undefined;
  }

  function set<K extends FieldName>(name: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [name]: value }));
    if (serverFields[name]) {
      setServerFields((s) => {
        const next = { ...s };
        delete next[name];
        return next;
      });
    }
  }

  const blur = (name: FieldName) => () => setTouched((t) => ({ ...t, [name]: true }));

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAttempted(true);
    setTopError(null);
    if (Object.keys(local).length > 0 || overCap) return;
    const input: CreateCampaignInput = {
      title: form.title.trim(),
      category: form.category,
      neighborhood: form.neighborhood.trim(),
      goalPoints: goalNum,
      paysFor: form.paysFor.trim(),
      payee: form.payee.trim(),
      ...(form.story.trim() ? { story: form.story.trim() } : {}),
    };
    setSubmitting(true);
    try {
      const { campaign } = await createCampaign(input);
      setCreated(campaign);
      setNotice(null);
      setForm(EMPTY);
      setTouched({});
      setAttempted(false);
      setServerFields({});
      void refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields && Object.keys(err.fields).length > 0) {
        setServerFields(err.fields);
        const known = Object.keys(err.fields).filter((k) => k in EMPTY);
        const unknown = Object.entries(err.fields).filter(([k]) => !(k in EMPTY));
        setTopError(
          unknown.length > 0
            ? unknown.map(([, v]) => v).join(' ')
            : known.length > 0
              ? 'Please fix the highlighted fields.'
              : messageOf(err),
        );
      } else if (err instanceof ApiClientError && err.code === 'NOT_CONNECTED') {
        setTopError('Your Bilt connection has ended. Connect again to start a campaign.');
        void refresh();
      } else {
        setTopError(messageOf(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  let body;
  if (created) {
    body = <Confirmation campaign={created} onAnother={() => setCreated(null)} />;
  } else if (loading && !member) {
    body = (
      <p className="bk-l4-loading" role="status">
        Loading…
      </p>
    );
  } else if (!member) {
    body = (
      <>
        {loadError ? (
          <div className="bk-l4-alert" role="alert">
            <p>Could not load your account: {loadError}</p>
            <p>
              <button type="button" className="bk-start-retry" onClick={() => void refresh()}>
                Try again
              </button>
            </p>
          </div>
        ) : null}
        <ConnectPrompt />
      </>
    );
  } else {
    body = (
      <form className="bk-card bk-start-form" onSubmit={onSubmit} noValidate aria-describedby="bk-start-review-note">
        <div className="bk-start-organizer">
          <span className="bk-l4-muted">Organizer</span>
          <strong>{memberName(member)}</strong>
          {member.mode === 'stub' ? <Badge tone="gold">{STUB_CONNECT_NOTE}</Badge> : null}
        </div>
        {member.mode === 'live' ? (
          <p className="bk-l4-muted">
            {liveMemberHasNoField(member) ? `${LIVE_NO_FIELD_NOTE} ` : null}
            {LIVE_LEDGER_NOTE}
          </p>
        ) : null}

        {topError ? (
          <div className="bk-l4-alert" role="alert">
            <p>{topError}</p>
          </div>
        ) : null}

        <Field
          label="Title"
          name="title"
          value={form.title}
          maxLength={80}
          onChange={(e) => set('title', e.target.value)}
          onBlur={blur('title')}
          error={errorFor('title')}
          required
        />
        <Field
          as="select"
          label="Category"
          name="category"
          value={form.category}
          options={CATEGORY_OPTIONS}
          onChange={(e) => set('category', e.target.value as Category)}
          hint={CATEGORY_HINT}
          error={errorFor('category')}
        />
        <Field
          label="Neighborhood"
          name="neighborhood"
          value={form.neighborhood}
          maxLength={60}
          onChange={(e) => set('neighborhood', e.target.value)}
          onBlur={blur('neighborhood')}
          error={errorFor('neighborhood')}
          required
        />
        <Field
          label="Goal in points"
          name="goalPoints"
          type="number"
          inputMode="numeric"
          min={1}
          max={GOAL_CAP_POINTS}
          step={1}
          value={form.goalPoints}
          onChange={(e) => set('goalPoints', e.target.value)}
          onBlur={blur('goalPoints')}
          hint={`Up to ${GOAL_CAP_POINTS.toLocaleString()} points.`}
          error={errorFor('goalPoints')}
          required
        />
        <Field
          as="textarea"
          label="What the money pays for"
          name="paysFor"
          value={form.paysFor}
          rows={3}
          maxLength={300}
          onChange={(e) => set('paysFor', e.target.value)}
          onBlur={blur('paysFor')}
          error={errorFor('paysFor')}
          required
        />
        <Field
          label="Payee"
          name="payee"
          value={form.payee}
          maxLength={80}
          onChange={(e) => set('payee', e.target.value)}
          onBlur={blur('payee')}
          hint="A named vendor or invoice, for example a grocer, a supply store or a league fee"
          error={errorFor('payee')}
          required
        />
        <Field
          as="textarea"
          label="Short story (optional)"
          name="story"
          value={form.story}
          rows={3}
          maxLength={600}
          onChange={(e) => set('story', e.target.value)}
          error={errorFor('story')}
        />

        <div className="bk-l4-actions">
          <Button type="submit" disabled={submitting || overCap} block>
            {submitting ? 'Sending for review…' : 'Send for review'}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <PageShell>
      <div className="bk-l4-page bk-start">
        <h1>Start a campaign</h1>
        <div className="bk-l4-note" id="bk-start-review-note">
          <p>Every campaign is reviewed before it goes live. Campaigns run for 30 days.</p>
        </div>
        {notice ? (
          <div className={`bk-start-notice ${notice.ok ? 'bk-start-notice-ok' : 'bk-l4-alert'}`} role="status">
            <p>{notice.text === CONNECTED_NOTICE && member?.mode === 'live' ? LIVE_CONNECTED_NOTICE : notice.text}</p>
            <button type="button" className="bk-start-notice-x" onClick={() => setNotice(null)} aria-label="Dismiss notice">
              ×
            </button>
          </div>
        ) : null}
        {body}
      </div>
    </PageShell>
  );
}
