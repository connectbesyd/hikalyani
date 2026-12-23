import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { replySchema, type ReplyInput } from '../replies/replies.schemas.js';
import { RepliesService } from '../replies/replies.service.js';
import { wishSchema, type WishInput } from '../wishes/wishes.schemas.js';
import { WishesService } from '../wishes/wishes.service.js';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import {
  createGuestSchema,
  guestId,
  inviteSlug,
  updateGuestSchema,
  type GuestInput,
} from './invites.schemas.js';
import { InvitesService } from './invites.service.js';

/** The address guests open: made from the event's title and first date. */
@Controller('events/:id/link')
export class EventLinkController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.invites.link(user.id, id);
  }
}

/** C11/C15: the checklist, and putting the invitation live or offline. */
@Controller('events/:id/publish')
export class PublishController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.invites.publishState(user.id, id);
  }

  @Post()
  @HttpCode(200)
  publish(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.invites.publish(user.id, id);
  }

  @Delete()
  unpublish(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.invites.unpublish(user.id, id);
  }
}

/** F: the invitation register. Each guest is sent the event's address with a message. */
@Controller('events/:id/guests')
export class RegisterController {
  constructor(private readonly invites: InvitesService) {}

  @Get()
  async list(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return { guests: await this.invites.list(user.id, id) };
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Body({ schema: createGuestSchema }) body: GuestInput,
  ) {
    return this.invites.create(user.id, id, body);
  }

  @Patch(':guestId')
  update(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('guestId', { schema: guestId }) guestId: string,
    @Body({ schema: updateGuestSchema }) body: GuestInput,
  ) {
    return this.invites.update(user.id, id, guestId, body);
  }

  @Delete(':guestId')
  @HttpCode(204)
  async delete(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Param('guestId', { schema: guestId }) guestId: string,
  ) {
    await this.invites.delete(user.id, id, guestId);
  }
}

/** What a guest opens from WhatsApp. No sign-in; rate limited. */
@Controller('invites')
@UseGuards(ThrottlerGuard)
export class InvitePageController {
  constructor(
    private readonly invites: InvitesService,
    private readonly replies: RepliesService,
    private readonly wishes: WishesService,
  ) {}

  @Public()
  @Get(':slug')
  open(@Param('slug', { schema: inviteSlug }) slug: string) {
    return this.invites.open(slug);
  }

  /** D4: a guest's reply. Tighter limit: a form a person fills in once. */
  @Public()
  @Post(':slug/replies')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  reply(@Param('slug', { schema: inviteSlug }) slug: string, @Body({ schema: replySchema }) body: ReplyInput) {
    return this.replies.submit(slug, body);
  }

  /** G1: a wish for the couple. It waits for the host to approve it. */
  @Public()
  @Post(':slug/wishes')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  wish(@Param('slug', { schema: inviteSlug }) slug: string, @Body({ schema: wishSchema }) body: WishInput) {
    return this.wishes.submit(slug, body);
  }

  /** The host's own look at the page, also before the event is published. */
  @Get(':slug/preview')
  preview(@CurrentUser() user: User, @Param('slug', { schema: inviteSlug }) slug: string) {
    return this.invites.preview(user.id, slug);
  }
}
