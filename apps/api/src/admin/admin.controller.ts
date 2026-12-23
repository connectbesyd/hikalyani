import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { sql } from 'drizzle-orm';
import { InjectDrizzle } from '@nestjs/drizzle';
import { z } from 'zod';
import type { Database } from '../db/database.js';
import { events, users } from '../db/schema.js';
import { EngagementService } from '../partners/engagement.service.js';
import { PartnersService } from '../partners/partners.service.js';
import type { User } from '../users/users.repository.js';
import { AdminService } from './admin.service.js';

/** M1 (basic) and M8: what the platform team sees. */
@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly partners: PartnersService,
    private readonly engagement: EngagementService,
    @InjectDrizzle() private readonly db: Database,
  ) {}

  @Get('overview')
  async overview(@CurrentUser() user: User) {
    this.admin.assert(user);
    const [u] = await this.db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(users);
    const [e] = await this.db
      .select({
        total: sql<number>`count(*)`.mapWith(Number),
        published: sql<number>`count(*) filter (where ${events.status} = 'published')`.mapWith(Number),
      })
      .from(events);
    return {
      users: u.n,
      events: e,
      photographers: await this.partners.counts(),
    };
  }

  /** The photographers' queue: every profile, with its owner. */
  @Get('photographers')
  async photographers(@CurrentUser() user: User) {
    this.admin.assert(user);
    return { photographers: await this.partners.adminList() };
  }

  /** I8: every review, so the team can hide one that breaks the rules. */
  @Get('reviews')
  async reviews(@CurrentUser() user: User) {
    this.admin.assert(user);
    return { reviews: await this.engagement.adminReviews() };
  }

  @Post('reviews/:id/hide')
  @HttpCode(200)
  hideReview(@CurrentUser() user: User, @Param('id', { schema: z.uuid() }) id: string) {
    this.admin.assert(user);
    return this.engagement.setReviewStatus(id, 'hidden');
  }

  @Post('reviews/:id/show')
  @HttpCode(200)
  showReview(@CurrentUser() user: User, @Param('id', { schema: z.uuid() }) id: string) {
    this.admin.assert(user);
    return this.engagement.setReviewStatus(id, 'shown');
  }

  /** M8: verify a profile: it goes live in the directory. */
  @Post('photographers/:id/approve')
  @HttpCode(200)
  approve(@CurrentUser() user: User, @Param('id', { schema: z.uuid() }) id: string) {
    this.admin.assert(user);
    return this.partners.setStatus(id, 'live');
  }

  /** Takes a profile out of the directory. */
  @Post('photographers/:id/hide')
  @HttpCode(200)
  hide(@CurrentUser() user: User, @Param('id', { schema: z.uuid() }) id: string) {
    this.admin.assert(user);
    return this.partners.setStatus(id, 'draft');
  }
}
