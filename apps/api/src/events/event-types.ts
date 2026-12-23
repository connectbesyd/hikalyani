/**
 * C1: the kinds of event a host can create. A wedding has two names
 * ("Revanth weds Athira"); the others have one.
 */
export const EVENT_TYPES = {
  wedding: { label: 'Wedding', couple: true, firstFunction: 'Wedding' },
  housewarming: { label: 'Housewarming', couple: false, firstFunction: 'Housewarming' },
  other: { label: 'Other', couple: false, firstFunction: 'Event' },
} as const;

export type EventType = keyof typeof EVENT_TYPES;
export const EVENT_TYPE_KEYS = Object.keys(EVENT_TYPES) as [EventType, ...EventType[]];

/**
 * C2: the functions a wedding can start with, in the order they happen.
 * The host ticks the ones they are planning; each becomes a function on the
 * same invitation.
 */
export const WEDDING_FUNCTIONS = {
  engagement: 'Engagement',
  haldi: 'Haldi',
  wedding: 'Wedding',
  reception: 'Reception',
} as const;

export type WeddingFunction = keyof typeof WEDDING_FUNCTIONS;
export const WEDDING_FUNCTION_KEYS = Object.keys(WEDDING_FUNCTIONS) as [WeddingFunction, ...WeddingFunction[]];

/** The names of a new event's first functions. */
export function initialFunctions(type: EventType, chosen?: readonly WeddingFunction[]): string[] {
  if (type !== 'wedding' || !chosen?.length) return [EVENT_TYPES[type].firstFunction];
  return WEDDING_FUNCTION_KEYS.filter((k) => chosen.includes(k)).map((k) => WEDDING_FUNCTIONS[k]);
}

/** The heading of the invitation, e.g. "Revanth weds Athira", "Thomas family". */
export function eventTitle(type: EventType, name1: string | null, name2: string | null): string {
  const a = name1?.trim() || '';
  const b = name2?.trim() || '';
  const { label, couple } = EVENT_TYPES[type];
  if (couple) {
    if (a && b) return `${a} weds ${b}`;
    return a || b || label;
  }
  // Housewarming: the family name. Other: the event's name, e.g. "Anu's 1st Birthday".
  return a || label;
}
