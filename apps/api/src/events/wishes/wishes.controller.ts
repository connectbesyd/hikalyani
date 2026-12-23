import { Body, Controller, Delete, Get, HttpCode, Param, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import { reviewWishSchema, type ReviewWishInput } from './wishes.schemas.js';
import { WishesService } from './wishes.service.js';

/** G2/G3: the host's (or co-host's) review of wishes. */
@Controller('events/:id/wishes')
export class WishesController {
  constructor(private readonly wishes: WishesService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.wishes.list(user.id, id);
  }

  /** Approve a wish for the wall, or take it off again. */
  @Patch(':wishId')
  review(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('wishId', { schema: z.uuid() }) wishId: string,
    @Body({ schema: reviewWishSchema }) body: ReviewWishInput,
  ) {
    return this.wishes.review(user.id, id, wishId, body);
  }

  @Delete(':wishId')
  @HttpCode(204)
  async delete(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('wishId', { schema: z.uuid() }) wishId: string,
  ) {
    await this.wishes.delete(user.id, id, wishId);
  }
}
