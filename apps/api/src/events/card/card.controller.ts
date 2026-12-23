import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import type { User } from '../../users/users.repository.js';
import { eventId } from '../events.schemas.js';
import { CARD_SIZE_KEYS } from './card.pdf.js';
import { CardService } from './card.service.js';

const cardQuery = z.object({
  size: z.enum(CARD_SIZE_KEYS).default('a5'),
  bleed: z.enum(['0', '1']).default('0'),
});

/** The host's printable invitation card. */
@Controller('events/:id/card.pdf')
export class CardController {
  constructor(private readonly card: CardService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async download(
    @CurrentUser() user: User,
    @Param('id', { schema: eventId }) id: string,
    @Query({ schema: cardQuery }) query: z.infer<typeof cardQuery>,
  ) {
    const { file, name } = await this.card.pdf(user.id, id, query.size, query.bleed === '1');
    return new StreamableFile(file, { type: 'application/pdf', disposition: `attachment; filename="${name}"` });
  }
}
