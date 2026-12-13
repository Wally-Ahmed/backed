import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import Badge from './Badge';
import { resetDemo } from '../lib/api';
import { useDemo } from '../lib/demo-context';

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
  const { bilt, member, refresh } = useDemo();
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  async function onReset() {
    if (!window.confirm('Reset the demo? This restores the seeded campaigns and signs out the demo member on this device.')) return;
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
              <div className="bk-member-chip" title={`${member.fieldLabel}: ${member.fieldValue}`}>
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
