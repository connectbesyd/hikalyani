import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import {
  editReplySchema,
  hostReplySchema,
  type EditReplyInput,
  type HostReplyInput,
} from './replies.schemas.js';
import { RepliesService } from './replies.service.js';

/** E2: the host's list of replies. */
@Controller('events/:id/replies')
export class RepliesController {
  constructor(private readonly replies: RepliesService) {}

  @Get()
  list(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.replies.list(user.id, id);
  }

  /** E4: download as a spreadsheet. */
  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="replies.csv"')
  export(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.replies.exportCsv(user.id, id);
  }

  @Post()
  add(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: hostReplySchema }) body: HostReplyInput,
  ) {
    return this.replies.add(user.id, id, body);
  }

  @Patch(':replyId')
  edit(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('replyId', { schema: z.uuid() }) replyId: string,
    @Body({ schema: editReplySchema }) body: EditReplyInput,
  ) {
    return this.replies.edit(user.id, id, replyId, body);
  }

  @Delete(':replyId')
  @HttpCode(204)
  async delete(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('replyId', { schema: z.uuid() }) replyId: string,
  ) {
    await this.replies.delete(user.id, id, replyId);
  }
}
