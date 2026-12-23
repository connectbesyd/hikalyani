import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { ThrottlerGuard } from '@nestjs/throttler';
import { z } from 'zod';
import { MAX_UPLOAD_BYTES } from '../events/photos/photos.controller.js';
import type { User } from '../users/users.repository.js';
import {
  directoryQuery,
  partnerProfileSchema,
  partnerSlug,
  photoKindSchema,
  type DirectoryQuery,
  type PartnerProfileInput,
} from './partners.schemas.js';
import { PartnersService } from './partners.service.js';

/** I1/I4/I9: photographers' portfolios. Their own profile needs sign-in; the directory and pages are public. */
@Controller('partners')
@UseGuards(ThrottlerGuard)
export class PartnersController {
  constructor(private readonly partners: PartnersService) {}

  /* The photographer's own profile. Declared before ':slug' so "me" is not read as an address. */

  @Get('me')
  async mine(@CurrentUser() user: User) {
    return { profile: await this.partners.mine(user.id) };
  }

  /** Creates the profile on the first save, then updates it. */
  @Put('me')
  save(@CurrentUser() user: User, @Body({ schema: partnerProfileSchema }) body: PartnerProfileInput) {
    return this.partners.save(user.id, body);
  }

  @Post('me/photos')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 } }))
  addPhoto(
    @CurrentUser() user: User,
    @Body({ schema: photoKindSchema }) body: z.infer<typeof photoKindSchema>,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    return this.partners.addPhoto(user.id, body.kind, file?.buffer);
  }

  @Delete('me/photos/:photoId')
  @HttpCode(204)
  deletePhoto(@CurrentUser() user: User, @Param('photoId', { schema: z.uuid() }) photoId: string) {
    return this.partners.deletePhoto(user.id, photoId);
  }

  /* Public. */

  @Public()
  @Get()
  async directory(@Query({ schema: directoryQuery }) query: DirectoryQuery) {
    return { partners: await this.partners.directory(query) };
  }

  @Public()
  @Get(':slug')
  profile(@Param('slug', { schema: partnerSlug }) slug: string) {
    return this.partners.publicProfile(slug);
  }
}
