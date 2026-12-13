import type { ReactNode } from 'react';

export interface BadgeProps {
  tone?: 'green' | 'gold' | 'danger' | 'dark';
  children: ReactNode;
}

export default function Badge({ tone = 'green', children }: BadgeProps) {
  const toneCls = tone === 'gold' ? 'bk-badge-gold' : tone === 'danger' ? 'bk-badge-danger' : tone === 'dark' ? 'bk-badge-dark' : '';
  return <span className={`bk-badge ${toneCls}`.trim()}>{children}</span>;
}
