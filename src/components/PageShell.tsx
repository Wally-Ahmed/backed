import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';

export interface PageShellProps {
  /** Badges shown in the header (e.g. "Demo data", Bilt mode label). */
  badges?: ReactNode;
  children: ReactNode;
}

const NAV: { to: string; label: string }[] = [
  { to: '/', label: 'Discover' },
  { to: '/start', label: 'Start a campaign' },
  { to: '/review', label: 'Review' },
  { to: '/sponsor', label: 'Sponsors' },
];

export default function PageShell({ badges, children }: PageShellProps) {
  return (
    <div className="bk-shell">
      <header className="bk-header">
        <div className="bk-header-top">
          <Link to="/" className="bk-brand">
            Backed
          </Link>
          <div className="bk-badges">{badges}</div>
        </div>
        <nav className="bk-nav" aria-label="Main">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === '/'}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="bk-main">{children}</main>
    </div>
  );
}
