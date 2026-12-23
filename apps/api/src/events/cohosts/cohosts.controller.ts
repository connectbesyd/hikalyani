import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import { addCohostSchema, cohostEmail, type AddCohostInput } from './cohosts.schemas.js';
import { CohostsService } from './cohosts.service.js';

/** E10: co-hosts, named by email address. */
@Controller('events/:id/cohosts')
export class CohostsController {
  constructor(private readonly cohosts: CohostsService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.cohosts.list(user, id);
  }

  @Post()
  add(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: addCohostSchema }) body: AddCohostInput,
  ) {
    return this.cohosts.add(user, id, body.email);
  }

  /** The owner removes anyone; a co-host can leave. */
  @Delete(':email')
  @HttpCode(200)
  async remove(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('email', { schema: cohostEmail }) email: string,
  ) {
    return (await this.cohosts.remove(user, id, email.toLowerCase())) ?? { left: true };
  }
}
