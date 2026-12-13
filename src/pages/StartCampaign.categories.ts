import type { Category } from '../../shared/types';
import { CATEGORY_LABELS } from '../lib/format';

/** The three allowed campaign categories, with the labels shown on screen. */
export const CATEGORY_OPTIONS: { value: Category; label: string }[] = (['food', 'school', 'humanitarian'] as const).map((value) => ({ value, label: CATEGORY_LABELS[value] }));

export function categoryLabel(c: string): string {
  return CATEGORY_OPTIONS.find((o) => o.value === c)?.label ?? c;
}

export function isAllowedCategory(c: string): c is Category {
  return CATEGORY_OPTIONS.some((o) => o.value === c);
}

export const CATEGORY_HINT = 'Not allowed: political campaigns, legal defense, anything resold, raffles or contests.';
