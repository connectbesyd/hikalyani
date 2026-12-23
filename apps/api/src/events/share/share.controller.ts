import { Controller, Get, Header, Param, StreamableFile, UseGuards } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ThrottlerGuard } from '@nestjs/throttler';
import { inviteSlug } from '../invites/invites.schemas.js';
import { ShareService } from './share.service.js';

/** D11: what a chat app shows when an invitation link is pasted. Public, like the page itself, and only for published events. */
@Controller('invites')
@UseGuards(ThrottlerGuard)
export class ShareController {
  constructor(private readonly share: ShareService) {}

  /** The tags for the page's head; the web server puts them into the page. */
  @Public()
  @Get(':slug/share')
  @Header('Cache-Control', 'public, max-age=60')
  meta(@Param('slug', { schema: inviteSlug }) slug: string) {
    return this.share.meta(slug);
  }

  @Public()
  @Get(':slug/share-image.jpg')
  @Header('Cache-Control', 'public, max-age=300')
  async image(@Param('slug', { schema: inviteSlug }) slug: string) {
    // A file, not a bare Buffer: Nest would write a Buffer out as JSON text.
    return new StreamableFile(await this.share.image(slug), { type: 'image/jpeg' });
  }
}
