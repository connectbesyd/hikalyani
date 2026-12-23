import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import type { ExpenseCategory } from './planner.constants.js';
import {
  budgetSchema,
  createExpenseSchema,
  createTaskSchema,
  updateExpenseSchema,
  updateTaskSchema,
  type BudgetInput,
  type ExpenseInput,
  type TaskInput,
} from './planner.schemas.js';
import { PlannerService } from './planner.service.js';

const uuid = z.uuid();

/** E18: what the host expects to spend, and has spent. */
@Controller('events/:id/budget')
export class BudgetController {
  constructor(private readonly planner: PlannerService) {}

  @Get()
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.planner.budget(user.id, id);
  }

  @Put()
  setTotal(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string, @Body({ schema: budgetSchema }) body: BudgetInput) {
    return this.planner.setTotal(user.id, id, body);
  }

  @Post('expenses')
  add(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: createExpenseSchema }) body: ExpenseInput & { title: string; category: ExpenseCategory },
  ) {
    return this.planner.addExpense(user.id, id, body);
  }

  @Patch('expenses/:expenseId')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('expenseId', { schema: uuid }) expenseId: string,
    @Body({ schema: updateExpenseSchema }) body: ExpenseInput,
  ) {
    return this.planner.updateExpense(user.id, id, expenseId, body);
  }

  @Delete('expenses/:expenseId')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('expenseId', { schema: uuid }) expenseId: string,
  ) {
    return this.planner.deleteExpense(user.id, id, expenseId);
  }
}

/** E18: the host's to-do list, with reminders. */
@Controller('events/:id/tasks')
export class TasksController {
  constructor(private readonly planner: PlannerService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.planner.tasks(user.id, id);
  }

  @Post()
  add(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: createTaskSchema }) body: TaskInput & { title: string },
  ) {
    return this.planner.addTask(user.id, id, body);
  }

  /** The starting checklist for this kind of event. Declared before ':taskId'. */
  @Post('suggested')
  @HttpCode(200)
  suggest(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.planner.suggest(user.id, id);
  }

  @Patch(':taskId')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('taskId', { schema: uuid }) taskId: string,
    @Body({ schema: updateTaskSchema }) body: TaskInput,
  ) {
    return this.planner.updateTask(user.id, id, taskId, body);
  }

  @Delete(':taskId')
  remove(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('taskId', { schema: uuid }) taskId: string,
  ) {
    return this.planner.deleteTask(user.id, id, taskId);
  }
}
