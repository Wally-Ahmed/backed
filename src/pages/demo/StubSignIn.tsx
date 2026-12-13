import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageShell from '../../components/PageShell';
import Card from '../../components/Card';
import Button from '../../components/Button';
import Badge from '../../components/Badge';
import { ApiClientError, biltStub } from '../../lib/api';
import './l4-shared.css';
import './StubPages.css';

function messageOf(err: unknown): string {
  if (err instanceof ApiClientError) {
    if (err.code === 'NETWORK_ERROR') return 'Could not reach the server. Check the connection and try again.';
    return err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong.';
}

export default function StubSignIn() {
  const [params] = useSearchParams();
  const state = params.get('state');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    if (!state) return;
    setBusy(true);
    setError(null);
    try {
      const res = await biltStub({ action: 'signin', state });
      if ('url' in res && typeof res.url === 'string' && res.url) {
        // replace, so Back after connecting does not land on this used sign-in page
        window.location.replace(res.url);
        return;
      }
      throw new Error('The demo sign-in did not return a next step.');
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <div className="bk-l4-page bk-stub">
        <span className="bk-stub-tag">
          <Badge tone="gold">Demo stand-in</Badge>
        </span>
        <h1>Demo stub sign-in</h1>
        <div className="bk-stub-notice" role="note">
          <p>This is not Bilt. It is a stand-in used until Bilt sign-in is connected. No account is contacted.</p>
        </div>

        {!state ? (
          <div className="bk-l4-alert" role="alert">
            <p>This sign-in link is missing its state, so it cannot continue. Start again from the app.</p>
            <p>
              <Link className="bk-l4-link" to="/">
                Back to Discover
              </Link>
            </p>
          </div>
        ) : (
          <Card className="bk-stub-card">
            <p>Continuing signs this device in as a demo member with a demo points balance. Nothing leaves this app.</p>
            {error ? (
              <div className="bk-l4-alert" role="alert">
                <p>{error}</p>
                <p>
                  <Link className="bk-l4-link" to="/">
                    Back to Discover
                  </Link>
                </p>
              </div>
            ) : null}
            <div className="bk-stub-actions">
              <Button onClick={signIn} disabled={busy}>
                {busy ? 'Signing in…' : 'Continue as Demo member'}
              </Button>
              <Link className="bk-stub-cancel-link" to="/">
                Cancel
              </Link>
            </div>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
