/** Lower-case ASCII words joined by dashes: "Revanth weds Athira" → "revanth-weds-athira". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The guest address of an event: its title and the date of its first function,
 * day-month-year, e.g. revanth-weds-athira-24-01-27. Null when there is no date.
 */
export function slugBase(title: string, firstDate: string | null): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(firstDate ?? '');
  if (!match) return null;
  const [, year, month, day] = match;
  return [slugify(title) || 'invitation', day, month, year.slice(2)].join('-');
}

/** True when `slug` is `base`, or `base` made unique with a number (`base-2`). */
export const isSlugOf = (slug: string, base: string) => slug === base || new RegExp(`^${base}-\\d+$`).test(slug);
