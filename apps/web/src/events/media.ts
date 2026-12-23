/** India time is +05:30 all year: the zone every function's date and time is in. */
const IST_OFFSET_MS = 5.5 * 3_600_000

/** An ISO time as the value of a date-and-time field, in India time: "2027-01-24T10:00". */
export function toIstInput(iso: string | null): string {
  if (!iso) return ''
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 16)
}

/** The value of a date-and-time field (India time) as an ISO time with its offset; null when empty. */
export function fromIstInput(local: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? `${local}:00+05:30` : null
}

/** How long after the start a stream is still "live": then it becomes "the recording". */
export const LIVE_HOURS = 12
