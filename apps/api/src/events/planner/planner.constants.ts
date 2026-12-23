/** What an expense is for. The web app words them. */
export const EXPENSE_CATEGORIES = [
  'venue',
  'catering',
  'photography',
  'decor',
  'clothes_jewellery',
  'invitation',
  'travel_stay',
  'gifts',
  'entertainment',
  'other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

/** A starting checklist by kind of event; the host can add it with one click and then change it. */
export const SUGGESTED_TASKS: Record<string, string[]> = {
  wedding: [
    'Fix the date and the functions',
    'Book the venue',
    'Book the caterer',
    'Book the photographer and videographer',
    'Book decor and flowers',
    'Buy clothes and jewellery',
    'Finalise the guest list',
    'Send the invitations',
    'Arrange stay and travel for guests',
    'Confirm all vendors a week before',
    'Give the caterer the final headcount',
  ],
  housewarming: [
    'Fix the muhurtham',
    'Book the priest',
    'Arrange the food',
    'Clean and decorate the house',
    'Buy the pooja items',
    'Send the invitations',
    'Confirm the headcount',
  ],
  other: ['Fix the date and the venue', 'Book the caterer', 'Arrange decor', 'Send the invitations', 'Confirm the headcount'],
};

/** Most rupees one amount can be: ten crore. */
export const MAX_AMOUNT = 100_000_000;
