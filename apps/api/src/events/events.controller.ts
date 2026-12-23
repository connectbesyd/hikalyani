import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../users/users.repository.js';
import {
  createEventSchema,
  createFunctionSchema,
  eventId,
  functionId,
  updateEventSchema,
  updateFunctionSchema,
  type CreateEvent,
  type CreateFunction,
  type UpdateEvent,
  type UpdateFunction,
} from './events.schemas.js';
import { EventsService } from './events.service.js';

/** Section C: the host's own events. Every route needs a signed-in user (global guard). */
@Controller('events')
export class EventsController {
  constructor(private readonly events: EventsService) {}

  @Get()
  async list(@CurrentUser() user: User) {
    return { events: await this.events.list(user.id) };
  }

  @Post()
  create(@CurrentUser() user: User, @Body({ schema: createEventSchema }) body: CreateEvent) {
    return this.events.create(user.id, body.type, body.functions);
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.events.get(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: updateEventSchema }) body: UpdateEvent,
  ) {
    return this.events.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.events.delete(user.id, id);
  }

  @Post(':id/functions')
  addFunction(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: createFunctionSchema }) body: CreateFunction,
  ) {
    return this.events.addFunction(user.id, id, body);
  }

  @Patch(':id/functions/:functionId')
  updateFunction(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('functionId', { schema: functionId }) fnId: string,
    @Body({ schema: updateFunctionSchema }) body: UpdateFunction,
  ) {
    return this.events.updateFunction(user.id, id, fnId, body);
  }

  @Delete(':id/functions/:functionId')
  @HttpCode(204)
  deleteFunction(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('functionId', { schema: functionId }) fnId: string,
  ) {
    return this.events.deleteFunction(user.id, id, fnId);
  }
}
