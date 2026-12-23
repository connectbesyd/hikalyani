import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, sql } from 'drizzle-orm';
import { canEdit } from '../../db/access.js';
import type { Database } from '../../db/database.js';
import { eventExpenses, events, eventTasks, type EventExpenseRow, type EventRow, type EventTaskRow } from '../../db/schema.js';
import { todayInIndia } from '../../partners/engagement.service.js';
import { EXPENSE_CATEGORIES, SUGGESTED_TASKS, type ExpenseCategory } from './planner.constants.js';
import type { BudgetInput, ExpenseInput, TaskInput } from './planner.schemas.js';

export interface ExpenseView {
  id: string;
  category: ExpenseCategory;
  title: string;
  vendor: string | null;
  planned: number;
  paid: number;
  /** Planned and not paid yet (never below 0). */
  toPay: number;
  dueDate: string | null;
  notes: string | null;
}

export interface BudgetView {
  /** What the host plans to spend in all; null until they say. */
  total: number | null;
  expenses: ExpenseView[];
  summary: {
    planned: number;
    paid: number;
    toPay: number;
    /** total - planned; null without a total. Negative: over budget. */
    left: number | null;
    overBudget: boolean;
    byCategory: { category: ExpenseCategory; planned: number; paid: number }[];
  };
}

export type TaskAttention = 'overdue' | 'due-today' | 'reminder';

export interface TaskView {
  id: string;
  title: string;
  notes: string | null;
  dueDate: string | null;
  remindAt: Date | null;
  done: boolean;
  /** Why it needs the host now; null for a finished task or one that can wait. */
  attention: TaskAttention | null;
}

export interface TasksView {
  tasks: TaskView[];
  counts: { open: number; done: number; needAttention: number };
}

@Injectable()
export class PlannerService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  /* ---------- budget ---------- */

  async budget(userId: string, eventId: string): Promise<BudgetView> {
    const event = await this.access(userId, eventId);
    const rows = await this.db
      .select()
      .from(eventExpenses)
      .where(eq(eventExpenses.eventId, eventId))
      .orderBy(asc(eventExpenses.createdAt), asc(eventExpenses.id));
    return budgetView(event.budgetTotal, rows);
  }

  async setTotal(userId: string, eventId: string, input: BudgetInput): Promise<BudgetView> {
    await this.access(userId, eventId);
    await this.db.update(events).set({ budgetTotal: input.total, updatedAt: sql`now()` }).where(eq(events.id, eventId));
    return this.budget(userId, eventId);
  }

  async addExpense(userId: string, eventId: string, input: ExpenseInput & { title: string; category: ExpenseCategory }) {
    await this.access(userId, eventId);
    await this.db.insert(eventExpenses).values({ ...strip(input), eventId });
    return this.budget(userId, eventId);
  }

  async updateExpense(userId: string, eventId: string, id: string, input: ExpenseInput) {
    await this.access(userId, eventId);
    const rows = await this.db
      .update(eventExpenses)
      .set({ ...strip(input), updatedAt: sql`now()` })
      .where(and(eq(eventExpenses.id, id), eq(eventExpenses.eventId, eventId)))
      .returning({ id: eventExpenses.id });
    if (!rows.length) throw new NotFoundException('Expense not found');
    return this.budget(userId, eventId);
  }

  async deleteExpense(userId: string, eventId: string, id: string) {
    await this.access(userId, eventId);
    const rows = await this.db
      .delete(eventExpenses)
      .where(and(eq(eventExpenses.id, id), eq(eventExpenses.eventId, eventId)))
      .returning({ id: eventExpenses.id });
    if (!rows.length) throw new NotFoundException('Expense not found');
    return this.budget(userId, eventId);
  }

  /* ---------- to-do list ---------- */

  async tasks(userId: string, eventId: string): Promise<TasksView> {
    await this.access(userId, eventId);
    const rows = await this.db
      .select()
      .from(eventTasks)
      .where(eq(eventTasks.eventId, eventId))
      .orderBy(asc(eventTasks.done), sql`${eventTasks.dueDate} asc nulls last`, asc(eventTasks.createdAt));
    return tasksView(rows);
  }

  async addTask(userId: string, eventId: string, input: TaskInput & { title: string }) {
    await this.access(userId, eventId);
    const { done: _done, ...values } = strip(input);
    await this.db.insert(eventTasks).values({ ...values, eventId });
    return this.tasks(userId, eventId);
  }

  async updateTask(userId: string, eventId: string, id: string, input: TaskInput) {
    await this.access(userId, eventId);
    const { done, ...values } = strip(input);
    const rows = await this.db
      .update(eventTasks)
      .set({ ...values, ...(done === undefined ? {} : { done, doneAt: done ? sql`now()` : null }) })
      .where(and(eq(eventTasks.id, id), eq(eventTasks.eventId, eventId)))
      .returning({ id: eventTasks.id });
    if (!rows.length) throw new NotFoundException('Task not found');
    return this.tasks(userId, eventId);
  }

  async deleteTask(userId: string, eventId: string, id: string) {
    await this.access(userId, eventId);
    const rows = await this.db
      .delete(eventTasks)
      .where(and(eq(eventTasks.id, id), eq(eventTasks.eventId, eventId)))
      .returning({ id: eventTasks.id });
    if (!rows.length) throw new NotFoundException('Task not found');
    return this.tasks(userId, eventId);
  }

  /** Adds the starting checklist for this kind of event, skipping tasks already on the list. */
  async suggest(userId: string, eventId: string): Promise<TasksView> {
    const event = await this.access(userId, eventId);
    const have = new Set(
      (await this.db.select({ title: eventTasks.title }).from(eventTasks).where(eq(eventTasks.eventId, eventId))).map((r) => r.title.toLowerCase()),
    );
    const wanted = (SUGGESTED_TASKS[event.type] ?? SUGGESTED_TASKS.other).filter((t) => !have.has(t.toLowerCase()));
    if (wanted.length) await this.db.insert(eventTasks).values(wanted.map((title) => ({ eventId, title })));
    return this.tasks(userId, eventId);
  }

  /** The event, if the user may work on it. */
  private async access(userId: string, eventId: string): Promise<EventRow> {
    const [event] = await this.db
      .select()
      .from(events)
      .where(and(eq(events.id, eventId), canEdit(userId)));
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }
}

/** Drops undefined, so an update changes only what it sends. */
function strip<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function budgetView(total: number | null, rows: EventExpenseRow[]): BudgetView {
  const expenses: ExpenseView[] = rows.map((r) => ({
    id: r.id,
    category: r.category as ExpenseCategory,
    title: r.title,
    vendor: r.vendor,
    planned: r.planned,
    paid: r.paid,
    toPay: Math.max(r.planned - r.paid, 0),
    dueDate: r.dueDate,
    notes: r.notes,
  }));
  const planned = expenses.reduce((n, e) => n + e.planned, 0);
  const left = total === null ? null : total - planned;
  return {
    total,
    expenses,
    summary: {
      planned,
      paid: expenses.reduce((n, e) => n + e.paid, 0),
      toPay: expenses.reduce((n, e) => n + e.toPay, 0),
      left,
      overBudget: left !== null && left < 0,
      byCategory: EXPENSE_CATEGORIES.map((category) => ({
        category,
        planned: expenses.filter((e) => e.category === category).reduce((n, e) => n + e.planned, 0),
        paid: expenses.filter((e) => e.category === category).reduce((n, e) => n + e.paid, 0),
      })).filter((c) => c.planned > 0 || c.paid > 0),
    },
  };
}

/** Why a task needs the host now: late, due today, or its reminder time has passed. */
export function attentionOf(task: Pick<EventTaskRow, 'done' | 'dueDate' | 'remindAt'>, now = new Date()): TaskAttention | null {
  if (task.done) return null;
  const today = todayInIndia(now);
  if (task.dueDate && task.dueDate < today) return 'overdue';
  if (task.dueDate && task.dueDate === today) return 'due-today';
  if (task.remindAt && task.remindAt <= now) return 'reminder';
  return null;
}

function tasksView(rows: EventTaskRow[]): TasksView {
  const tasks = rows.map((r) => ({
    id: r.id,
    title: r.title,
    notes: r.notes,
    dueDate: r.dueDate,
    remindAt: r.remindAt,
    done: r.done,
    attention: attentionOf(r),
  }));
  return {
    tasks,
    counts: { open: tasks.filter((t) => !t.done).length, done: tasks.filter((t) => t.done).length, needAttention: tasks.filter((t) => t.attention).length },
  };
}
