import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { DONATE_AMOUNTS } from '../../shared/types';
import type { BiltInfo, Campaign, DonateResponse, PublicMember } from '../../shared/types';
import PageShell, { LIVE_CONNECT_NOTE, LIVE_LEDGER_NOTE, LIVE_NO_FIELD_NOTE, liveMemberHasNoField, STUB_CONNECT_NOTE, useLiveSignIn } from '../components/PageShell';
import ProgressBar from '../components/ProgressBar';
import StampCard from '../components/StampCard';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { ApiClientError, biltOAuthStart, createCheckout, donate, getCampaign, verifyCheckout } from '../lib/api';
import { useDemo } from '../lib/demo-context';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  daysLeftLabel,
  formatDollars,
  formatNumber,
  isPublic,
  newIdempotencyKey,
  ordinal,
} from '../lib/format';
import './CampaignDetail.css';

const CONNECTED_NOTICE = 'Connected. You can back campaigns with your points now.';
const LIVE_CONNECTED_NOTICE = 'Signed in with Bilt. You can back campaigns in this demo now.';

interface Loaded {
  campaign: Campaign;
  member: PublicMember | null;
  bilt: BiltInfo | null;
}

type Notice = { tone: 'ok' | 'warn'; text: string } | null;

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'checking'; checkoutId: string }
  | { kind: 'credited'; checkoutId: string; amountCents: number; repeat: boolean }
  | { kind: 'paid'; checkoutId: string }
  | { kind: 'pending'; checkoutId: string }
  | { kind: 'ended'; checkoutId: string; status: 'cancelled' | 'failed' }
  | { kind: 'error'; checkoutId: string; message: string };

function errMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong.';
}

function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** Read and strip the one-shot return params (?bilt=..., ?checkout=...) from the URL. */
function takeReturnParams(): { bilt: string | null; reason: string | null; checkout: string | null } {
  const params = new URLSearchParams(window.location.search);
  const out = { bilt: params.get('bilt'), reason: params.get('reason'), checkout: params.get('checkout') };
  if (out.bilt || out.checkout) {
    params.delete('bilt');
    params.delete('reason');
    params.delete('checkout');
    const qs = params.toString();
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  }
  return out;
}

export default function CampaignDetail() {
  const { id = '' } = useParams();
  return <CampaignView key={id} id={id} />;
}

function CampaignView({ id }: { id: string }) {
  const demo = useDemo();
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<{ message: string; notFound: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [verify, setVerify] = useState<VerifyState>({ kind: 'idle' });
  const [freshStamp, setFreshStamp] = useState<number | null>(null);
  const handledReturn = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCampaign(id);
      setData({ campaign: res.campaign, member: res.member, bilt: res.bilt });
      setLoadError(null);
    } catch (err) {
      setLoadError({ message: errMessage(err), notFound: err instanceof ApiClientError && err.status === 404 });
    } finally {
      setLoading(false);
    }
  }, [id]);

  const runVerify = useCallback(async (checkoutId: string) => {
    setVerify({ kind: 'checking', checkoutId });
    try {
      const res = await verifyCheckout(checkoutId);
      setData((d) => (d ? { ...d, campaign: res.campaign } : d));
      if (res.credited || res.alreadyCredited) {
        setVerify({ kind: 'credited', checkoutId, amountCents: res.campaign.sponsor?.purchaseOffer?.contributionCents ?? 0, repeat: !res.credited });
      } else if (res.status === 'pending') {
        setVerify({ kind: 'pending', checkoutId });
      } else if (res.status === 'cancelled' || res.status === 'failed') {
        setVerify({ kind: 'ended', checkoutId, status: res.status });
      } else {
        setVerify({ kind: 'paid', checkoutId });
      }
    } catch (err) {
      setVerify({ kind: 'error', checkoutId, message: errMessage(err) });
    }
  }, []);

  useEffect(() => {
    if (handledReturn.current) return;
    handledReturn.current = true;
    const ret = takeReturnParams();
    if (ret.bilt === 'connected') {
      setNotice({ tone: 'ok', text: CONNECTED_NOTICE });
      void demo.refresh();
    } else if (ret.bilt === 'error') {
      setNotice({ tone: 'warn', text: `Sign-in did not finish${ret.reason ? ` (${ret.reason})` : ''}. Try connecting again.` });
      void demo.refresh();
    }
    void load().then(() => {
      if (ret.checkout) void runVerify(ret.checkout);
    });
    // Run once per campaign view; the guard above keeps StrictMode from verifying twice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onDonated = useCallback(
    (res: DonateResponse) => {
      setData((d) => (d ? { ...d, campaign: res.campaign, member: res.member ?? d.member } : d));
      const sp = res.campaign.sponsor;
      if (res.match.unlockedCents > 0 && sp && sp.matchPerSupporterCents > 0) {
        setFreshStamp(Math.floor(sp.matchUsedCents / sp.matchPerSupporterCents) - 1);
      } else {
        setFreshStamp(null);
      }
      void demo.refresh();
    },
    [demo],
  );

  const onDisconnected = useCallback(() => {
    setData((d) => (d ? { ...d, member: null } : d));
  }, []);

  if (!data) {
    return (
      <PageShell>
        <p className="bk-back">
          <Link to="/">← All campaigns</Link>
        </p>
        {loadError ? (
          <div className="bk-state bk-state-error" role="alert">
            <h1 className="bk-state-title">{loadError.notFound ? 'Campaign not found' : 'This campaign could not load'}</h1>
            <p>{loadError.notFound ? 'It may have been removed, or the demo was reset.' : loadError.message}</p>
            {loadError.notFound ? (
              <Link to="/" className="bk-btn bk-btn-ghost">
                Browse campaigns
              </Link>
            ) : (
              <Button variant="ghost" onClick={() => void load()} disabled={loading}>
                {loading ? 'Trying again…' : 'Try again'}
              </Button>
            )}
          </div>
        ) : (
          <div className="bk-detail-skeleton" aria-busy="true" aria-label="Loading campaign">
            <div className="bk-skel-line bk-skel-title" />
            <div className="bk-skel-line" />
            <div className="bk-skel-block" />
          </div>
        )}
      </PageShell>
    );
  }

  const { campaign: c, member } = data;
  const bilt = data.bilt ?? demo.bilt;
  const live = c.status === 'approved';
  const funded = c.status === 'funded';
  const sponsor = c.sponsor;

  return (
    <PageShell>
      <p className="bk-back">
        <Link to="/">← All campaigns</Link>
      </p>

      {notice ? (
        <div className={`bk-notice bk-notice-${notice.tone}`} role="status">
          {/* A live member's points are real; this demo's ledger is not. Do not say "with your points". */}
          <span>{notice.text === CONNECTED_NOTICE && data?.member?.mode === 'live' ? LIVE_CONNECTED_NOTICE : notice.text}</span>
          <button type="button" className="bk-notice-x" onClick={() => setNotice(null)} aria-label="Dismiss notice">
            ×
          </button>
        </div>
      ) : null}

      <article className="bk-detail">
        <header className="bk-detail-head">
          <div className="bk-detail-tags">
            <Badge>{CATEGORY_LABELS[c.category]}</Badge>
            {funded ? <Badge tone="gold">Funded</Badge> : null}
            {!isPublic(c) ? <Badge tone={c.status === 'rejected' ? 'danger' : 'gold'}>{STATUS_LABELS[c.status]}</Badge> : null}
          </div>
          <h1 className="bk-detail-title">{c.title}</h1>
          <p className="bk-detail-place">
            {c.neighborhood}
            {live ? <> · {daysLeftLabel(c.endsAt)}</> : null}
          </p>
        </header>

        <aside className="bk-detail-side" aria-label="Back this campaign">
          <section className="bk-panel bk-raised">
            <p className="bk-raised-big">
              <strong>{formatNumber(c.pointsRaised)}</strong>
              <span> / {formatNumber(c.goalPoints)} points</span>
            </p>
            <ProgressBar value={c.pointsRaised} max={c.goalPoints} label="Points raised" hideCaption tone={funded ? 'gold' : 'forest'} />
            <p className="bk-raised-meta">
              <span>
                <strong>{formatNumber(c.supporterCount)}</strong> {c.supporterCount === 1 ? 'supporter' : 'supporters'}
              </span>
              <span>{Math.round((Math.min(c.pointsRaised, c.goalPoints) / Math.max(1, c.goalPoints)) * 100)}% of goal</span>
            </p>
          </section>

          {live ? (
            <DonatePanel campaign={c} member={member} bilt={bilt} onDonated={onDonated} onDisconnected={onDisconnected} />
          ) : funded ? (
            <section className="bk-panel bk-funded">
              <p className="bk-funded-mark">Funded</p>
              <p>This campaign reached its goal. Thank you to all {formatNumber(c.supporterCount)} supporters.</p>
              {c.fundsUsedNote ? <p className="bk-funded-note">{c.fundsUsedNote}</p> : null}
            </section>
          ) : (
            <section className="bk-panel bk-review-state">
              <p className="bk-review-status">{STATUS_LABELS[c.status]}</p>
              <p>
                {c.status === 'pending'
                  ? 'A reviewer checks every campaign before it goes live. It cannot take points yet.'
                  : c.status === 'changes_requested'
                    ? 'The reviewer asked for changes before this campaign can go live.'
                    : 'This campaign was not approved and cannot take points.'}
              </p>
              {c.reviewNote ? (
                <p className="bk-review-note">
                  <span>Reviewer note</span>
                  {c.reviewNote}
                </p>
              ) : null}
            </section>
          )}

          {sponsor ? (
            <section className="bk-panel bk-sponsor" aria-labelledby="bk-sponsor-title">
              <p className="bk-panel-kicker">Sponsor match{c.seeded ? ' · fictional sponsor' : ''}</p>
              <h2 id="bk-sponsor-title" className="bk-sponsor-title">
                {sponsor.name} adds {formatDollars(sponsor.matchPerSupporterCents)} for every new supporter
              </h2>
              <StampCard sponsor={sponsor} freshIndex={freshStamp} />
              <ProgressBar
                value={sponsor.matchUsedCents}
                max={sponsor.matchBudgetCents}
                label="Sponsor match used"
                valueText={`${formatDollars(sponsor.matchUsedCents)} of ${formatDollars(sponsor.matchBudgetCents)} used`}
                maxText={sponsor.matchUsedCents >= sponsor.matchBudgetCents ? 'Match complete' : `${formatDollars(sponsor.matchBudgetCents - sponsor.matchUsedCents)} left`}
                tone="gold"
                size="sm"
              />
              {sponsor.purchaseOffer && sponsor.purchaseOffer.contributedCents > 0 ? (
                <p className="bk-sponsor-extra">
                  Plus <strong>{formatDollars(sponsor.purchaseOffer.contributedCents)}</strong> from grocery purchases
                </p>
              ) : null}
            </section>
          ) : null}

          {live && sponsor?.purchaseOffer ? (
            <GroceriesCard campaign={c} member={member} bilt={bilt} verify={verify} onVerify={runVerify} />
          ) : null}
        </aside>

        <div className="bk-detail-main">
          <section className="bk-story">
            <h2 className="bk-visually-hidden">The story</h2>
            {c.story
              .split(/\n{2,}/)
              .filter(Boolean)
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
          </section>

          <dl className="bk-facts">
            <div>
              <dt>Where the points go</dt>
              <dd>{c.paysFor}</dd>
            </div>
            <div>
              <dt>Paid to</dt>
              <dd>{c.payee}</dd>
            </div>
            <div>
              <dt>Organizer</dt>
              <dd className="bk-organizer">
                <span>{c.organizer.name}</span>
                {c.organizer.vetted ? <Badge>Vetted</Badge> : null}
                {c.seeded ? <span className="bk-fictional">fictional</span> : null}
              </dd>
            </div>
            {live ? (
              <div>
                <dt>Ends</dt>
                <dd>
                  {new Date(c.endsAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} ({daysLeftLabel(c.endsAt)})
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      </article>
    </PageShell>
  );
}

/* ------------------------------------------------------------------ */

function ConnectPrompt({ campaignId, purpose }: { campaignId: string; bilt: BiltInfo | null; purpose: string }) {
  const liveSignIn = useLiveSignIn();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onConnect() {
    setPending(true);
    setError(null);
    try {
      const { url } = await biltOAuthStart(`/campaign/${campaignId}`);
      window.location.assign(url);
    } catch (err) {
      setError(errMessage(err));
      setPending(false);
    }
  }

  return (
    <div className="bk-connect">
      <p className="bk-connect-why">{purpose}</p>
      <Button block onClick={onConnect} disabled={pending}>
        {pending ? 'Opening sign-in…' : 'Connect your Bilt account'}
      </Button>
      {/* Sign-in is the labeled demo stub unless the live Member MCP sign-in is on for this origin
          (bilt.signIn === 'live'); bilt.mode describes the checkout only. */}
      <p className="bk-fineprint">{liveSignIn ? LIVE_CONNECT_NOTE : STUB_CONNECT_NOTE}</p>
      {error ? (
        <p className="bk-inline-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function DonatePanel(props: {
  campaign: Campaign;
  member: PublicMember | null;
  bilt: BiltInfo | null;
  onDonated(res: DonateResponse): void;
  onDisconnected(): void;
}) {
  const { campaign: c, member, bilt, onDonated, onDisconnected } = props;
  const [amount, setAmount] = useState<number>(DONATE_AMOUNTS[1]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ res: DonateResponse; sponsorName: string | null; paysFor: string } | null>(null);
  // One key per attempt; a retry of the same amount after a failure reuses it.
  const attempt = useRef<{ key: string; points: number } | null>(null);

  async function onDonate() {
    if (pending) return;
    if (!attempt.current || attempt.current.points !== amount) attempt.current = { key: newIdempotencyKey(), points: amount };
    setPending(true);
    setError(null);
    try {
      const res = await donate({ campaignId: c.id, points: amount, idempotencyKey: attempt.current.key });
      attempt.current = null;
      setResult({ res, sponsorName: c.sponsor?.name ?? res.campaign.sponsor?.name ?? null, paysFor: c.paysFor });
      onDonated(res);
    } catch (err) {
      setError(errMessage(err));
      if (err instanceof ApiClientError && err.status === 401) onDisconnected();
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="bk-panel bk-donate" aria-labelledby="bk-donate-title">
      <h2 id="bk-donate-title" className="bk-donate-title">
        Back with points
      </h2>

      {result ? <Confirmation {...result} onAgain={() => setResult(null)} /> : null}

      {!member ? (
        <ConnectPrompt campaignId={c.id} bilt={bilt} purpose="Connect to give points to this campaign." />
      ) : result ? null : (
        <>
          <p className="bk-member-line">
            {member.fieldLabel}: <strong>{member.fieldValue}</strong>
          </p>
          {member.mode === 'live' ? (
            <p className="bk-fineprint bk-live-note">
              {liveMemberHasNoField(member) ? `${LIVE_NO_FIELD_NOTE} ` : null}
              {LIVE_LEDGER_NOTE}
            </p>
          ) : null}
          <fieldset className="bk-amounts">
            <legend>Choose an amount</legend>
            {DONATE_AMOUNTS.map((a) => (
              <label key={a} className={`bk-amount${amount === a ? ' is-active' : ''}`}>
                <input type="radio" name="bk-amount" value={a} checked={amount === a} onChange={() => setAmount(a)} />
                <span className="bk-amount-n">{formatNumber(a)}</span>
                <span className="bk-amount-u">points</span>
              </label>
            ))}
          </fieldset>
          <Button variant="gold" block onClick={onDonate} disabled={pending} aria-busy={pending}>
            {pending ? 'Sending points…' : `Give ${formatNumber(amount)} points`}
          </Button>
          {c.sponsor && c.sponsor.matchUsedCents < c.sponsor.matchBudgetCents ? (
            <p className="bk-fineprint">
              First time backing this? {c.sponsor.name} adds {formatDollars(c.sponsor.matchPerSupporterCents)}.
            </p>
          ) : null}
          {error ? (
            <p className="bk-inline-error" role="alert">
              {error}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function Confirmation({ res, sponsorName, paysFor, onAgain }: { res: DonateResponse; sponsorName: string | null; paysFor: string; onAgain(): void }) {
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
        {formatNumber(donation.points)} points toward {lowerFirst(paysFor)}.
      </p>
      {campaign.status === 'funded' ? <p className="bk-confirm-line bk-confirm-gold">This gift completed the goal. The campaign is funded.</p> : null}
      {campaign.status === 'approved' ? (
        <button type="button" className="bk-linkbtn" onClick={onAgain}>
          Give again
        </button>
      ) : null}
    </div>
  );
}

function GroceriesCard(props: {
  campaign: Campaign;
  member: PublicMember | null;
  bilt: BiltInfo | null;
  verify: VerifyState;
  onVerify(checkoutId: string): void;
}) {
  const { campaign: c, member, bilt, verify, onVerify } = props;
  const offer = c.sponsor!.purchaseOffer!;
  const sponsorName = c.sponsor!.name;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onBuy() {
    setPending(true);
    setError(null);
    try {
      const res = await createCheckout(c.id);
      if (res.presentation.kind === 'redirect') {
        window.location.assign(res.presentation.url);
        return;
      }
      setError('This checkout type is not supported in this build.');
    } catch (err) {
      setError(errMessage(err));
    }
    setPending(false);
  }

  const modeNote =
    bilt?.mode === 'staging' ? 'Bilt staging checkout. Test cards only, no real charge.' : 'Demo stub checkout, not Bilt’s checkout. No charge.';

  return (
    <section className="bk-panel bk-groceries" aria-labelledby="bk-groceries-title">
      <p className="bk-panel-kicker">Groceries that give</p>
      <h2 id="bk-groceries-title" className="bk-groceries-title">
        Buy a {offer.itemName} at {sponsorName} and unlock +{formatDollars(offer.contributionCents)} for this campaign
      </h2>

      <VerifyMessage verify={verify} onVerify={onVerify} />

      {!member ? (
        <ConnectPrompt campaignId={c.id} bilt={bilt} purpose="Connect to buy with your Bilt account." />
      ) : (
        <>
          <Button variant="ghost" block onClick={onBuy} disabled={pending}>
            {pending ? 'Opening checkout…' : `Buy the bag, ${formatDollars(offer.priceCents)}`}
          </Button>
          <p className="bk-fineprint">{modeNote}</p>
          <p className="bk-fineprint">The purchase gives you nothing back in this demo. It works like a gift.</p>
        </>
      )}
      {error ? (
        <p className="bk-inline-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function VerifyMessage({ verify, onVerify }: { verify: VerifyState; onVerify(checkoutId: string): void }) {
  switch (verify.kind) {
    case 'idle':
      return null;
    case 'checking':
      return (
        <p className="bk-verify" role="status">
          Checking your purchase…
        </p>
      );
    case 'credited':
      return (
        <p className="bk-verify bk-verify-ok" role="status">
          {verify.repeat
            ? `This purchase was already counted. Its +${formatDollars(verify.amountCents)} sponsor contribution is added only once.`
            : `+${formatDollars(verify.amountCents)} sponsor contribution added`}
        </p>
      );
    case 'paid':
      return (
        <p className="bk-verify" role="status">
          Payment confirmed.
        </p>
      );
    case 'pending':
      return (
        <div className="bk-verify bk-verify-wait" role="status">
          <span>Payment not confirmed yet.</span>
          <button type="button" className="bk-linkbtn" onClick={() => onVerify(verify.checkoutId)}>
            Check again
          </button>
        </div>
      );
    case 'ended':
      return (
        <p className="bk-verify bk-verify-warn" role="status">
          {verify.status === 'cancelled' ? 'Checkout was cancelled. Nothing was charged.' : 'The payment did not go through. Nothing was added.'}
        </p>
      );
    case 'error':
      return (
        <div className="bk-verify bk-verify-warn" role="alert">
          <span>Could not check the purchase: {verify.message}</span>
          <button type="button" className="bk-linkbtn" onClick={() => onVerify(verify.checkoutId)}>
            Check again
          </button>
        </div>
      );
  }
}
