import type { Campaign, CampaignStatus, Category } from '../../shared/types';

const DAY_MS = 24 * 60 * 60 * 1000;

export const CATEGORY_LABELS: Record<Category, string> = {
  food: 'Food banks and pantries',
  school: 'School events and resources',
  humanitarian: 'Humanitarian and community aid',
};

export const CATEGORY_SHORT: Record<Category, string> = {
  food: 'Food',
  school: 'School',
  humanitarian: 'Community aid',
};

export const STATUS_LABELS: Record<CampaignStatus, string> = {
  pending: 'Pending review',
  changes_requested: 'Changes requested',
  approved: 'Live',
  rejected: 'Rejected',
  funded: 'Funded',
};

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function formatPoints(n: number): string {
  return `${formatNumber(n)} pts`;
}

/** Cents as dollars: 300 -> "$3", 250 -> "$2.50". */
export function formatDollars(cents: number): string {
  const dollars = cents / 100;
  const whole = Number.isInteger(dollars);
  return dollars.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function daysLeft(endsAt: string, now: number = Date.now()): number {
  const t = Date.parse(endsAt);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.ceil((t - now) / DAY_MS));
}

export function daysLeftLabel(endsAt: string): string {
  const d = daysLeft(endsAt);
  if (d <= 0) return 'Ended';
  return d === 1 ? '1 day left' : `${d} days left`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function hasMatchAvailable(c: Campaign): boolean {
  return !!c.sponsor && c.sponsor.matchUsedCents < c.sponsor.matchBudgetCents && c.status === 'approved';
}

export function isPublic(c: Campaign): boolean {
  return c.status === 'approved' || c.status === 'funded';
}

export function newIdempotencyKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}
