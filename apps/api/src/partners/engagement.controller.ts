import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { eventId } from '../events/events.schemas.js';
import { linksSchema, type LinksInput } from '../events/media/media.schemas.js';
import type { User } from '../users/users.repository.js';
import { EngagementService } from './engagement.service.js';
import {
  creditSchema,
  enquirySchema,
  enquiryStatusSchema,
  partnerSlug,
  reviewSchema,
  type CreditInput,
  type EnquiryInput,
  type EnquiryStatusInput,
  type ReviewInput,
} from './partners.schemas.js';

const uuid = z.uuid();

/** I6: a family writes to a photographer (public), and the photographer reads and answers (signed in). */
@Controller('partners')
@UseGuards(ThrottlerGuard)
export class PartnerEngagementController {
  constructor(private readonly engagement: EngagementService) {}

  @Public()
  @Post(':slug/enquiries')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  enquire(@Param('slug', { schema: partnerSlug }) slug: string, @Body({ schema: enquirySchema }) body: EnquiryInput) {
    return this.engagement.submitEnquiry(slug, body);
  }

  @Get('me/enquiries')
  enquiries(@CurrentUser() user: User) {
    return this.engagement.enquiries(user.id);
  }

  @Patch('me/enquiries/:enquiryId')
  setStatus(
    @CurrentUser() user: User,
    @Param('enquiryId', { schema: uuid }) id: string,
    @Body({ schema: enquiryStatusSchema }) body: EnquiryStatusInput,
  ) {
    return this.engagement.setEnquiryStatus(user.id, id, body);
  }

  @Delete('me/enquiries/:enquiryId')
  @HttpCode(204)
  deleteEnquiry(@CurrentUser() user: User, @Param('enquiryId', { schema: uuid }) id: string) {
    return this.engagement.deleteEnquiry(user.id, id);
  }

  @Get('me/requests')
  requests(@CurrentUser() user: User) {
    return this.engagement.requests(user.id);
  }

  @Post('me/requests/:eventId/accept')
  @HttpCode(204)
  accept(@CurrentUser() user: User, @Param('eventId', { schema: uuid }) id: string) {
    return this.engagement.respond(user.id, id, 'accepted');
  }

  /** D9: the album and live stream links for an event they accepted. */
  @Put('me/requests/:eventId/links')
  links(
    @CurrentUser() user: User,
    @Param('eventId', { schema: uuid }) id: string,
    @Body({ schema: linksSchema }) body: LinksInput,
  ) {
    return this.engagement.setLinks(user.id, id, body);
  }

  @Post('me/requests/:eventId/decline')
  @HttpCode(204)
  decline(@CurrentUser() user: User, @Param('eventId', { schema: uuid }) id: string) {
    return this.engagement.respond(user.id, id, 'declined');
  }
}

/** D14/I8: the host credits a photographer on an event, and reviews them afterwards. */
@Controller('events/:id/photographer')
export class EventPhotographerController {
  constructor(private readonly engagement: EngagementService) {}

  @Get()
  get(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.engagement.credit(user, id);
  }

  @Put()
  set(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string, @Body({ schema: creditSchema }) body: CreditInput) {
    return this.engagement.setCredit(user, id, body);
  }

  @Delete()
  remove(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string) {
    return this.engagement.removeCredit(user, id);
  }

  @Put('review')
  review(@CurrentUser() user: User, @Param('id', { schema: eventId }) id: string, @Body({ schema: reviewSchema }) body: ReviewInput) {
    return this.engagement.saveReview(user, id, body);
  }
}
