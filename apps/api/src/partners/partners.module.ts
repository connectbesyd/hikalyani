import { Module } from '@nestjs/common';
import { AdminController } from '../admin/admin.controller.js';
import { AdminService } from '../admin/admin.service.js';
import { PhotoProcessor } from '../events/photos/photo-processor.js';
import { EngagementRepository } from './engagement.repository.js';
import { EngagementService } from './engagement.service.js';
import { EventPhotographerController, PartnerEngagementController } from './engagement.controller.js';
import { PartnersController } from './partners.controller.js';
import { PartnersRepository } from './partners.repository.js';
import { PartnersService } from './partners.service.js';

/** Photographer portfolios (section I) and the admin area that verifies them (section M). */
@Module({
  controllers: [PartnersController, PartnerEngagementController, EventPhotographerController, AdminController],
  providers: [PartnersService, PartnersRepository, PhotoProcessor, AdminService, EngagementService, EngagementRepository],
  exports: [AdminService, EngagementRepository],
})
export class PartnersModule {}
