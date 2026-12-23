import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { StorageDisk, serveFile } from '@nestjs/storage';
import type { Request, Response } from 'express';
import { z } from 'zod';
import type { User } from '../../users/users.repository.js';
import { PhotosService, photoKey } from './photos.service.js';

/** Phone photos are a few MB; 15 MB leaves room for large camera files. */
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const uuid = z.uuid();
const uploadSchema = z.strictObject({ kind: z.enum(['hero', 'gallery']) });
const focusSchema = z.strictObject({ focalX: z.number().min(0).max(1), focalY: z.number().min(0).max(1) });
const orderSchema = z.strictObject({ ids: z.array(z.uuid()).max(100) });

/** C7/C8: the host's photos of an event. */
@Controller('events/:id/photos')
export class EventPhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5 } }))
  upload(
    @CurrentUser() user: User,
    @Param('id', { schema: uuid }) eventId: string,
    @Body({ schema: uploadSchema }) body: z.infer<typeof uploadSchema>,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    return this.photos.upload(user.id, eventId, body.kind, file?.buffer);
  }

  /** Gallery order: the ids of every gallery photo, first to last. Static path before ':photoId'. */
  @Put('order')
  reorder(
    @CurrentUser() user: User,
    @Param('id', { schema: uuid }) eventId: string,
    @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>,
  ) {
    return this.photos.reorderGallery(user.id, eventId, body.ids);
  }

  @Patch(':photoId')
  setFocus(
    @CurrentUser() user: User,
    @Param('id', { schema: uuid }) eventId: string,
    @Param('photoId', { schema: uuid }) photoId: string,
    @Body({ schema: focusSchema }) body: z.infer<typeof focusSchema>,
  ) {
    return this.photos.setFocus(user.id, eventId, photoId, body.focalX, body.focalY);
  }

  @Delete(':photoId')
  @HttpCode(204)
  delete(
    @CurrentUser() user: User,
    @Param('id', { schema: uuid }) eventId: string,
    @Param('photoId', { schema: uuid }) photoId: string,
  ) {
    return this.photos.delete(user.id, eventId, photoId);
  }
}

const fileSchema = z.enum(['sm.webp', 'md.webp', 'lg.webp']);

/**
 * Serves photo files. Public: guests see them on the event page (section D).
 * Ids are random UUIDs, so a draft's photos can't be found by guessing.
 */
@Controller('photos')
export class PhotoFilesController {
  constructor(private readonly disk: StorageDisk) {}

  @Public()
  @Get(':photoId/:file')
  serve(
    @Param('photoId', { schema: uuid }) photoId: string,
    @Param('file', { schema: fileSchema }) file: z.infer<typeof fileSchema>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const size = file.replace('.webp', '') as 'sm' | 'md' | 'lg';
    return serveFile(this.disk, photoKey(photoId, size), { req, res, disposition: 'inline' });
  }
}
