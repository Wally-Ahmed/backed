import type { Category } from '../../shared/types';

/** The three allowed campaign categories, with the labels shown on screen. */
export const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: 'food', label: 'Local food banks and pantries' },
  { value: 'school', label: 'School events and resources' },
  { value: 'humanitarian', label: 'Humanitarian and community aid' },
];

export function categoryLabel(c: string): string {
  return CATEGORY_OPTIONS.find((o) => o.value === c)?.label ?? c;
}

export function isAllowedCategory(c: string): c is Category {
  return CATEGORY_OPTIONS.some((o) => o.value === c);
}

export const CATEGORY_HINT = 'Not allowed: political campaigns, legal defense, anything resold, raffles or contests.';
