import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import { mediaSchema, type MediaInput } from './media.schemas.js';
import { MediaService } from './media.service.js';

/** D9/E7: the event's photo album and live stream. */
@Controller('events/:id/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.media.get(user.id, id);
  }

  @Put()
  set(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string, @Body({ schema: mediaSchema }) body: MediaInput) {
    return this.media.set(user.id, id, body);
  }
}
