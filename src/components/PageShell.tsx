import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import type { BiltInfo, PublicMember } from '../../shared/types';
import Badge from './Badge';
import { getBiltMember, resetDemo } from '../lib/api';
import { useDemo } from '../lib/demo-context';

// ---- Sign-in wording shared by the header and the connect prompts ----

import { LIVE_CONNECT_NOTE, LIVE_LEDGER_NOTE, LIVE_NO_FIELD_NOTE, STUB_CONNECT_NOTE } from '../lib/signin-notes';

export { LIVE_CONNECT_NOTE, LIVE_LEDGER_NOTE, LIVE_NO_FIELD_NOTE, STUB_CONNECT_NOTE };

/** A live member whose sign-in worked but gave no field to show. */
export function liveMemberHasNoField(member: PublicMember | null): boolean {
  return member?.mode === 'live' && member.fieldLabel === 'Bilt account';
}

// Which sign-in this page's origin gets. `bilt-member` answers for the origin
// of the request; the `bilt` in the campaigns responses does not know it. The
// answer cannot change while the page is open, so it is asked for once.
let biltForOrigin: Promise<BiltInfo | null> | null = null;

function loadBiltForOrigin(): Promise<BiltInfo | null> {
  biltForOrigin ??= getBiltMember()
    .then((res) => res.bilt ?? null)
    .catch(() => {
      biltForOrigin = null; // ask again next time
      return null;
    });
  return biltForOrigin;
}

/** The Bilt label for this page's origin; `loaded` is false until the answer (or its failure) is in. */
function useBiltForOriginState(): { loaded: boolean; info: BiltInfo | null } {
  const [state, setState] = useState<{ loaded: boolean; info: BiltInfo | null }>({ loaded: false, info: null });
  useEffect(() => {
    let current = true;
    void loadBiltForOrigin().then((value) => {
      if (current) setState({ loaded: true, info: value });
    });
    return () => {
      current = false;
    };
  }, []);
  return state;
}

/** The Bilt label for this page's origin, once known; null before that or when it could not be read. */
export function useBiltForOrigin(): BiltInfo | null {
  return useBiltForOriginState().info;
}

/** True when "Connect" on this page goes to Bilt's real sign-in (`bilt.signIn === 'live'`). */
export function useLiveSignIn(): boolean {
  return useBiltForOrigin()?.signIn === 'live';
}

/** Which note belongs under a Connect button. Pure, so it can be tested without a browser. */
export function connectNoteFor(state: { loaded: boolean; info: BiltInfo | null }): string | null {
  if (!state.loaded) return null;
  return state.info?.signIn === 'live' ? LIVE_CONNECT_NOTE : STUB_CONNECT_NOTE;
}

/**
 * The note under a Connect button: null until this origin's sign-in kind is
 * known, so the "Demo stub sign-in" wording never flashes on a page whose
 * Connect goes to Bilt's real sign-in.
 */
export function useConnectNote(): string | null {
  return connectNoteFor(useBiltForOriginState());
}

export interface PageShellProps {
  /** Extra badges shown in the header, after "Demo data" and the Bilt label. */
  badges?: ReactNode;
  children: ReactNode;
}

const NAV: { to: string; label: string; demo?: boolean }[] = [
  { to: '/', label: 'Discover' },
  { to: '/start', label: 'Start a campaign' },
  { to: '/sponsor', label: 'Sponsor view' },
  { to: '/review', label: 'Reviewer view', demo: true },
];

export default function PageShell({ badges, children }: PageShellProps) {
  const demo = useDemo();
  const { member, refresh } = demo;
  // Where the live sign-in is on, the label that names it replaces the plain one.
  const originBilt = useBiltForOrigin();
  const bilt = originBilt?.signIn === 'live' ? originBilt : demo.bilt;
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  async function onReset() {
    if (!window.confirm('Reset the demo? This restores the seeded campaigns and signs out the member on this device.')) return;
    setResetting(true);
    setResetError(null);
    try {
      await resetDemo();
      await refresh();
      navigate('/');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="bk-shell">
      <a className="bk-skip" href="#bk-main">
        Skip to content
      </a>
      <header className="bk-header">
        <div className="bk-header-inner">
          <div className="bk-header-top">
            <Link to="/" className="bk-brand" aria-label="Backed, give where you live. Home">
              <span className="bk-brand-mark" aria-hidden="true">
                B
              </span>
              <span className="bk-brand-text">
                <span className="bk-brand-name">Backed</span>
                <span className="bk-brand-tag">give where you live</span>
              </span>
            </Link>
            <button type="button" className="bk-reset" onClick={onReset} disabled={resetting}>
              {resetting ? 'Resetting…' : 'Reset demo'}
            </button>
          </div>
          <nav className="bk-nav" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}>
                {n.label}
                {n.demo ? <span className="bk-nav-demo">demo</span> : null}
              </NavLink>
            ))}
          </nav>
          <div className="bk-statusbar">
            <div className="bk-badges">
              <Badge tone="dark">Demo data</Badge>
              {bilt ? <Badge tone="dark">{bilt.label}</Badge> : null}
              {badges}
            </div>
            {member ? (
              <div
                className="bk-member-chip"
                title={liveMemberHasNoField(member) ? LIVE_NO_FIELD_NOTE : `${member.fieldLabel}: ${member.fieldValue}`}
              >
                <span className="bk-member-dot" aria-hidden="true" />
                <span className="bk-member-name">{member.mode === 'stub' ? 'Demo member' : 'Bilt member'}</span>
                <span className="bk-member-field">
                  {member.fieldLabel}: <strong>{member.fieldValue}</strong>
                </span>
              </div>
            ) : null}
          </div>
          {resetError ? (
            <p className="bk-header-error" role="alert">
              Reset failed: {resetError}
            </p>
          ) : null}
        </div>
      </header>
      <main className="bk-main" id="bk-main">
        {children}
      </main>
    </div>
  );
}
