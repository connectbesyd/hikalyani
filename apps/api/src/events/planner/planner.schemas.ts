import { z } from 'zod';
import { optionalText } from '../events.schemas.js';
import { EXPENSE_CATEGORIES, MAX_AMOUNT } from './planner.constants.js';

const rupees = z.int('Enter a whole number of rupees').min(0, 'Enter 0 or more').max(MAX_AMOUNT, 'That is more than 10 crore');
const date = z
  .union([z.literal(''), z.null(), z.iso.date('Enter a date')])
  .transform((v) => (v ? v : null))
  .optional();

/** E18: the total the host plans to spend. Null clears it. */
export const budgetSchema = z.strictObject({ total: rupees.nullable() });
export type BudgetInput = z.infer<typeof budgetSchema>;

const title = z.string().trim().min(1, 'Enter what it is for').max(120, 'Keep it under 120 characters');

const expenseFields = {
  category: z.enum(EXPENSE_CATEGORIES, { error: 'Choose a category' }),
  title,
  vendor: optionalText(80),
  dueDate: date,
  notes: optionalText(500),
};

export const createExpenseSchema = z.strictObject({ ...expenseFields, planned: rupees.default(0), paid: rupees.default(0) });
// An update must not fill in defaults: what is not sent stays as it was.
export const updateExpenseSchema = z.strictObject({ ...expenseFields, planned: rupees.optional(), paid: rupees.optional() }).partial();
export type ExpenseInput = z.infer<typeof updateExpenseSchema>;

/** The reminder time, with its offset: 2027-01-20T09:00:00+05:30. */
const remindAt = z
  .union([z.literal(''), z.null(), z.iso.datetime({ offset: true, error: 'Enter a date and time' })])
  .transform((v) => (v ? new Date(v) : null))
  .optional();

export const createTaskSchema = z.strictObject({
  title: z.string().trim().min(1, 'Enter the task').max(160, 'Keep it under 160 characters'),
  notes: optionalText(500),
  dueDate: date,
  remindAt,
});
export const updateTaskSchema = createTaskSchema.partial().extend({ done: z.boolean().optional() });
export type TaskInput = z.infer<typeof updateTaskSchema>;
