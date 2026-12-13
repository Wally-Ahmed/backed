import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageShell from '../components/PageShell';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import WhopUpsell from '../components/WhopUpsell';
import { ApiClientError, getWhopAccess } from '../lib/api';
import { sponsorView, WHOP_DEMO_LABEL, WHOP_GATE_WAIT_MS, WHOP_PLAN_NAME } from '../../shared/whop';
import { Link } from 'react-router-dom';
import type { WhopClientState } from '../../shared/whop';
import { DEFAULT_SPONSOR_INPUTS, sponsorImpact } from '../../shared/calculator';
import type { SponsorInputs } from '../../shared/calculator';
import './demo/l4-shared.css';
import './SponsorCalculator.css';

type Key = keyof SponsorInputs;

const FIELDS: { key: Key; label: string; hint: string; min: number; max: number; step: number; money: boolean }[] = [
  { key: 'matchPerDonor', label: 'Match per new supporter', hint: 'Dollars the sponsor adds for each new supporter.', min: 0, max: 20, step: 0.5, money: true },
  { key: 'donorCap', label: 'Supporter cap', hint: 'Most new supporters the sponsor will match.', min: 0, max: 500, step: 1, money: false },
  { key: 'perPurchaseContribution', label: 'Contribution per purchase', hint: 'Dollars the sponsor gives per sponsored purchase.', min: 0, max: 20, step: 0.5, money: true },
  { key: 'avgTicket', label: 'Average ticket', hint: 'What a typical customer spends.', min: 0, max: 100, step: 0.5, money: true },
  { key: 'variableCost', label: 'Variable cost per purchase', hint: 'Cost of the goods in that ticket.', min: 0, max: 100, step: 0.5, money: true },
  { key: 'incrementalPurchases', label: 'Extra purchases', hint: 'Purchases the sponsorship brings in.', min: 0, max: 500, step: 1, money: false },
];

function money(n: number): string {
  const abs = Math.abs(n);
  const s = Number.isInteger(abs) ? abs.toLocaleString('en-US') : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '-' : ''}$${s}`;
}

function pct(fraction: number): string {
  const p = Math.round(fraction * 1000) / 10;
  return `${p.toLocaleString('en-US')}%`;
}

const toStrings = (i: SponsorInputs) => Object.fromEntries(Object.entries(i).map(([k, v]) => [k, String(v)])) as Record<Key, string>;

/** The Backed Partners gate state. Any failure here leaves the calculator open. */
function useWhopGate(demo: boolean) {
  const [state, setState] = useState<WhopClientState>({ status: 'loading' });
  const [userInput, setUserInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q: { user?: string; demo?: 'member' | 'none' }) => {
    try {
      const response = await getWhopAccess(q);
      setState({ status: 'ready', response });
      setError(null);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'BAD_WHOP_USER') {
        setError(err.message);
        return;
      }
      setState({ status: 'failed' });
    }
  }, []);

  useEffect(() => {
    void load(demo ? { demo: 'none' } : {});
    // Never hold the page: after a short wait the calculator shows (fail open).
    const t = setTimeout(() => setState((s) => (s.status === 'loading' ? { status: 'loading', slow: true } : s)), WHOP_GATE_WAIT_MS);
    return () => clearTimeout(t);
  }, [demo, load]);

  const run = async (q: { user?: string; demo?: 'member' | 'none' }) => {
    setChecking(true);
    try {
      await load(q);
    } finally {
      setChecking(false);
    }
  };

  return {
    state,
    userInput,
    setUserInput,
    checking,
    error,
    check: () => run({ user: userInput.trim() }),
    simulate: () => run({ demo: 'member' }),
  };
}

export default function SponsorCalculator() {
  const [params] = useSearchParams();
  const gate = useWhopGate(params.get('whop') === 'demo');
  const view = sponsorView(gate.state);
  const gateResponse = gate.state.status === 'ready' ? gate.state.response : null;
  const member = gateResponse?.reason === 'member' || gateResponse?.reason === 'demo_member';
  const gateOffNote = import.meta.env.DEV && gateResponse?.source === 'off';

  const [raw, setRaw] = useState<Record<Key, string>>(() => toStrings(DEFAULT_SPONSOR_INPUTS));

  const inputs = useMemo(() => {
    const out = {} as SponsorInputs;
    for (const f of FIELDS) {
      const n = Number(raw[f.key]);
      out[f.key] = raw[f.key].trim() === '' || !Number.isFinite(n) || n < 0 ? 0 : n;
    }
    return out;
  }, [raw]);

  const out = useMemo(() => sponsorImpact(inputs), [inputs]);
  const losing = out.incrementalProfit < 0;
  const barMax = Math.max(out.totalSponsorCost, out.incrementalContribution, 1);

  const readBack = losing
    ? `At ${money(inputs.matchPerDonor)} per new supporter, ${inputs.incrementalPurchases.toLocaleString('en-US')} extra purchases bring about a ${money(Math.abs(out.incrementalProfit))} loss on ${money(out.totalSponsorCost)} of sponsorship.`
    : `At ${money(inputs.matchPerDonor)} per new supporter, ${inputs.incrementalPurchases.toLocaleString('en-US')} extra purchases bring about ${money(out.incrementalProfit)} profit on ${money(out.totalSponsorCost)} of sponsorship.`;

  const breakEven = Number.isFinite(out.breakEvenPurchases) ? `${out.breakEvenPurchases.toLocaleString('en-US')} purchases` : 'Never';

  return (
    <PageShell>
      <div className="bk-l4-page bk-sponsor">
        <div className="bk-sponsor-title">
          <h1>Is sponsoring worth it?</h1>
          <Badge tone="gold">Illustrative assumptions</Badge>
        </div>
        <p className="bk-l4-lede">
          A local business sponsors a campaign by matching each new supporter and adding a little per purchase. Change the numbers to see when it pays for
          itself. These are illustrative assumptions, not real sponsor data.
        </p>

        {view === 'pending' ? (
          <p className="bk-l4-muted" role="status">
            Checking {WHOP_PLAN_NAME} access...
          </p>
        ) : view === 'upsell' && gateResponse ? (
          <WhopUpsell
            response={gateResponse}
            userInput={gate.userInput}
            onUserInput={gate.setUserInput}
            onCheck={() => void gate.check()}
            onSimulate={() => void gate.simulate()}
            checking={gate.checking}
            error={gate.error}
          />
        ) : (
          <>
        {member ? (
          <p className="bk-whop-member" role="status">
            <Badge tone="gold">{WHOP_PLAN_NAME} member</Badge>
            {gateResponse?.source === 'demo' ? <Badge tone="dark">{WHOP_DEMO_LABEL}</Badge> : <span className="bk-l4-muted">Checked with Whop</span>}
          </p>
        ) : null}
        {gateOffNote ? (
          <p className="bk-l4-muted bk-whop-dev-note">
            Whop gate off (no key). <Link to="/sponsor?whop=demo">Preview Backed Partners gate ({WHOP_DEMO_LABEL})</Link>
          </p>
        ) : null}
        {/* Phone only: keeps the two key numbers in view while the inputs below are edited. */}
        <div className="bk-sponsor-summary" aria-hidden="true">
          <div>
            <span className="bk-sponsor-summary-label">Total sponsor cost</span>
            <span className="bk-sponsor-summary-value">{money(out.totalSponsorCost)}</span>
          </div>
          <div>
            <span className="bk-sponsor-summary-label">Break-even</span>
            <span className="bk-sponsor-summary-value">{breakEven}</span>
          </div>
        </div>

        <div className="bk-sponsor-grid">
          <Card className="bk-sponsor-inputs">
            <h2>Assumptions</h2>
            {FIELDS.map((f) => {
              const id = `bk-sponsor-${f.key}`;
              const value = raw[f.key];
              const sliderValue = Math.min(f.max, Math.max(f.min, inputs[f.key]));
              return (
                <div className="bk-sponsor-field" key={f.key}>
                  <div className="bk-sponsor-field-top">
                    <label className="bk-field-label" htmlFor={id}>
                      {f.label}
                      {f.money ? ' ($)' : ''}
                    </label>
                    <input
                      id={id}
                      className="bk-input bk-sponsor-number"
                      type="number"
                      inputMode="decimal"
                      min={f.min}
                      step={f.step}
                      value={value}
                      onChange={(e) => setRaw((r) => ({ ...r, [f.key]: e.target.value }))}
                      aria-describedby={`${id}-hint`}
                    />
                  </div>
                  <input
                    className="bk-sponsor-range"
                    type="range"
                    min={f.min}
                    max={f.max}
                    step={f.step}
                    value={sliderValue}
                    onChange={(e) => setRaw((r) => ({ ...r, [f.key]: e.target.value }))}
                    aria-label={`${f.label} slider`}
                  />
                  <span id={`${id}-hint`} className="bk-field-hint">
                    {f.hint}
                  </span>
                </div>
              );
            })}
            <Button variant="ghost" onClick={() => setRaw(toStrings(DEFAULT_SPONSOR_INPUTS))}>
              Reset to defaults
            </Button>
          </Card>

          <div className="bk-sponsor-results" aria-live="polite">
            <div className="bk-sponsor-tiles">
              <div className="bk-sponsor-tile">
                <span className="bk-sponsor-tile-label">Total sponsor cost</span>
                <span className="bk-sponsor-tile-value">{money(out.totalSponsorCost)}</span>
              </div>
              <div className={`bk-sponsor-tile ${losing ? 'bk-sponsor-tile-bad' : ''}`}>
                <span className="bk-sponsor-tile-label">Incremental profit</span>
                <span className="bk-sponsor-tile-value">{money(out.incrementalProfit)}</span>
              </div>
              <div className={`bk-sponsor-tile ${losing ? 'bk-sponsor-tile-bad' : ''}`}>
                <span className="bk-sponsor-tile-label">Return on sponsorship</span>
                <span className="bk-sponsor-tile-value">{pct(out.returnOnSponsorship)}</span>
              </div>
              <div className="bk-sponsor-tile">
                <span className="bk-sponsor-tile-label">Break-even</span>
                <span className="bk-sponsor-tile-value">{breakEven}</span>
              </div>
            </div>

            {losing ? (
              <p className="bk-sponsor-warning" role="status">
                Unprofitable at this match
              </p>
            ) : null}

            <p className="bk-sponsor-readback">{readBack}</p>

            <Card className="bk-sponsor-bars">
              <h2>Cost against what it brings in</h2>
              <div className="bk-sponsor-bar-row">
                <span className="bk-sponsor-bar-label">Sponsor cost</span>
                <div className="bk-sponsor-bar-track" aria-hidden="true">
                  <div className="bk-sponsor-bar bk-sponsor-bar-cost" style={{ width: `${(out.totalSponsorCost / barMax) * 100}%` }} />
                </div>
                <span className="bk-sponsor-bar-value">{money(out.totalSponsorCost)}</span>
              </div>
              <div className="bk-sponsor-bar-row">
                <span className="bk-sponsor-bar-label">Contribution from extra purchases</span>
                <div className="bk-sponsor-bar-track" aria-hidden="true">
                  <div className="bk-sponsor-bar bk-sponsor-bar-gain" style={{ width: `${(Math.max(0, out.incrementalContribution) / barMax) * 100}%` }} />
                </div>
                <span className="bk-sponsor-bar-value">{money(out.incrementalContribution)}</span>
              </div>
              {!Number.isFinite(out.breakEvenPurchases) ? (
                <p className="bk-l4-muted">The average ticket does not cover the variable cost, so no number of purchases breaks even.</p>
              ) : null}
            </Card>
          </div>
        </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
