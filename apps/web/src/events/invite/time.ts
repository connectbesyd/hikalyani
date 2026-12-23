import type { EventFunction } from '../../api'

/** Event dates and times are Kerala time; every guest sees them so. */
const ZONE = 'Asia/Kolkata'

/** A function's start as an instant: its date and time are IST (UTC+5:30). */
export const startOf = (f: Pick<EventFunction, 'date' | 'startTime'>): Date | null =>
  f.date ? new Date(`${f.date}T${f.startTime ?? '00:00'}:00+05:30`) : null

const endOf = (f: EventFunction): Date | null => {
  const start = startOf(f)
  if (!start) return null
  if (f.endTime && f.endTime > (f.startTime ?? '00:00')) return new Date(`${f.date}T${f.endTime}:00+05:30`)
  return new Date(start.getTime() + 2 * 3_600_000) // a calendar entry needs an end: two hours
}

/** When the first dated function starts. */
export function firstStart(functions: EventFunction[]): Date | null {
  const starts = functions.map(startOf).filter((d): d is Date => !!d)
  return starts.length ? new Date(Math.min(...starts.map((d) => d.getTime()))) : null
}

const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: ZONE, ...opts }).format(d)

/** "Sunday, 24 January 2027" */
export const longDate = (d: Date) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
/** "24 January 2027" */
export const shortDate = (d: Date) => fmt(d, { day: 'numeric', month: 'long', year: 'numeric' })

/** "6:30 PM", or "6:30 – 10:00 PM" with an end time. */
export function timeRange(f: EventFunction): string | null {
  const t = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
  }
  if (!f.startTime) return null
  return f.endTime ? `${t(f.startTime)} – ${t(f.endTime)}` : t(f.startTime)
}

/** A reply-by date ("2027-01-10") in words. */
export function dayInWords(iso: string): string {
  return shortDate(new Date(`${iso}T12:00:00+05:30`))
}

/** D6: an .ics file for one function, for "Add to calendar". */
export function calendarFile(f: EventFunction, title: string): string | null {
  const start = startOf(f)
  const end = endOf(f)
  if (!start || !end) return null
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const text = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Besyd//Invitation//EN',
    'BEGIN:VEVENT',
    `UID:${f.id}@besyd`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(end)}`,
    `SUMMARY:${text(`${f.name} — ${title}`)}`,
    `LOCATION:${text([f.venueName, f.venueAddress].filter(Boolean).join(', '))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
}

/** Splits milliseconds into days, hours, minutes and seconds. */
export function splitDuration(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 }
}
