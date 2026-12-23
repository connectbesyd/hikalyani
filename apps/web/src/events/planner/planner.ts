export const EXPENSE_CATEGORIES = [
  { key: 'venue', label: 'Venue' },
  { key: 'catering', label: 'Catering' },
  { key: 'photography', label: 'Photography' },
  { key: 'decor', label: 'Decor and flowers' },
  { key: 'clothes_jewellery', label: 'Clothes and jewellery' },
  { key: 'invitation', label: 'Invitations and cards' },
  { key: 'travel_stay', label: 'Travel and stay' },
  { key: 'gifts', label: 'Gifts' },
  { key: 'entertainment', label: 'Music and entertainment' },
  { key: 'other', label: 'Other' },
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]['key']

export const categoryLabel = (key: string) => EXPENSE_CATEGORIES.find((c) => c.key === key)?.label ?? key

/** Rupees the Indian way: ₹1,25,000. */
export const rupees = (n: number) => `₹${new Intl.NumberFormat('en-IN').format(n)}`

/** A reminder time for people to read, in India time: "20 Jan, 9:00 am". */
export const reminderText = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(iso))

export const ATTENTION_TEXT = { overdue: 'Overdue', 'due-today': 'Due today', reminder: 'Reminder' } as const
