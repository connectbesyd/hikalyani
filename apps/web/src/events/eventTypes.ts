/**
 * C1 event types, as the builder shows them. Keys and the title rule match
 * apps/api/src/events/event-types.ts; the title is computed here too so it
 * updates as the host types.
 */
export interface EventTypeInfo {
  key: string
  label: string
  /** Two names ("Revanth weds Athira") or one. */
  couple: boolean
  /** Shown on the picker card. */
  description: string
  name1Label: string
  name1Placeholder: string
}

export const EVENT_TYPES: EventTypeInfo[] = [
  {
    key: 'wedding',
    label: 'Wedding',
    couple: true,
    description: 'Engagement, Haldi, Wedding and Reception, on one invitation',
    name1Label: 'Name',
    name1Placeholder: 'e.g. Revanth',
  },
  {
    key: 'housewarming',
    label: 'Housewarming',
    couple: false,
    description: 'Invite family and friends to your new home',
    name1Label: 'Family name',
    name1Placeholder: 'e.g. Thomas family',
  },
  {
    key: 'other',
    label: 'Others',
    couple: false,
    description: 'Birthdays, baptism, anniversaries, get-togethers and more',
    name1Label: 'Event name',
    name1Placeholder: "e.g. Anu's 1st Birthday",
  },
]

/** C2: the functions a wedding can start with, in the order they happen (keys match the API). */
export const WEDDING_FUNCTIONS = [
  { key: 'engagement', label: 'Engagement' },
  { key: 'haldi', label: 'Haldi' },
  { key: 'wedding', label: 'Wedding' },
  { key: 'reception', label: 'Reception' },
] as const
export type WeddingFunction = (typeof WEDDING_FUNCTIONS)[number]['key']

export const eventType = (key: string): EventTypeInfo => EVENT_TYPES.find((t) => t.key === key) ?? EVENT_TYPES.at(-1)!

export function eventTitle(type: string, name1: string | null, name2: string | null): string {
  const a = name1?.trim() || ''
  const b = name2?.trim() || ''
  const { label, couple } = eventType(type)
  if (couple) return a && b ? `${a} weds ${b}` : a || b || label
  // Housewarming: the family name. Others: the event's name, e.g. "Anu's 1st Birthday".
  return a || (type === 'other' ? 'Other' : label)
}

/** "2027-01-24" → "Sun, 24 Jan 2027" */
export function formatDate(iso: string | null): string {
  if (!iso) return 'Date not set'
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
