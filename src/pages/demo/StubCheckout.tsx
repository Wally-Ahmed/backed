import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Badge from '../../components/Badge';
import { ApiClientError, biltStub } from '../../lib/api';
import { safeReturnPath } from './returnPath';
import './l4-shared.css';
import './StubPages.css';

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === 'NETWORK_ERROR') return 'Could not reach the server. Check the connection and try again.';
    return err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

function price(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function StubCheckout() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const checkoutId = params.get('checkout');
  const item = params.get('item');
  const amountRaw = params.get('amountCents');
  const amountCents = amountRaw !== null && /^\d+$/.test(amountRaw) ? Number(amountRaw) : null;
  const returnTo = safeReturnPath(params.get('return'));
  const [busy, setBusy] = useState<'complete' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(kind: 'complete' | 'cancel') {
    if (!checkoutId) return;
    setBusy(kind);
    setError(null);
    try {
      await biltStub(kind === 'complete' ? { action: 'complete-checkout', checkoutId } : { action: 'cancel-checkout', checkoutId });
      // replace, so Back from the campaign does not reopen this finished checkout
      navigate(returnTo, { replace: true });
    } catch (err) {
      setError(messageOf(err));
      setBusy(null);
    }
  }

  return (
    <PageShell>
      <div className="bk-l4-page bk-stub">
        <span className="bk-stub-tag">
          <Badge tone="gold">Demo stand-in</Badge>
        </span>
        <h1>Demo stub checkout</h1>
        <div className="bk-stub-notice" role="note">
          <p>
            This is not Bilt&apos;s checkout. Nothing is charged and nothing is delivered. It stands in for Bilt&apos;s staging checkout until credentials
            are connected.
          </p>
          <p className="bk-stub-external">
            Want to see Bilt&apos;s own simulated checkout? Try{' '}
            <a href="https://developers.bilt.com/playground/" target="_blank" rel="noopener noreferrer">
              Bilt&apos;s Checkout Studio
            </a>
            <span className="bk-visually-hidden"> (opens in a new tab)</span>
          </p>
        </div>

        {!checkoutId ? (
          <div className="bk-l4-alert" role="alert">
            <p>This checkout link is missing its checkout id, so it cannot continue.</p>
            <p>
              <Link className="bk-l4-link" to={returnTo}>
                Go back
              </Link>
            </p>
          </div>
        ) : (
          <Card className="bk-stub-card">
            <div className="bk-stub-item">
              <span className="bk-stub-item-name">{item || 'Sponsor purchase'}</span>
              <span className="bk-stub-item-price">{amountCents !== null ? price(amountCents) : 'Price not given'}</span>
            </div>
            <p className="bk-l4-muted">Test purchase only. The app confirms the outcome with its own server when you return.</p>
            {error ? (
              <div className="bk-l4-alert" role="alert">
                <p>{error}</p>
                <p>
                  <Link className="bk-l4-link" to={returnTo}>
                    Go back
                  </Link>
                </p>
              </div>
            ) : null}
            <div className="bk-stub-actions">
              <Button onClick={() => act('complete')} disabled={busy !== null}>
                {busy === 'complete' ? 'Completing…' : 'Complete test purchase'}
              </Button>
              <Button variant="ghost" onClick={() => act('cancel')} disabled={busy !== null}>
                {busy === 'cancel' ? 'Cancelling…' : 'Cancel'}
              </Button>
            </div>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
