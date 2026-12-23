import { Module } from '@nestjs/common';
import { PartnersModule } from '../partners/partners.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { BudgetController, TasksController } from './planner/planner.controller.js';
import { PlannerService } from './planner/planner.service.js';
import { CardController } from './card/card.controller.js';
import { CardService } from './card/card.service.js';
import { ShareController } from './share/share.controller.js';
import { ShareService } from './share/share.service.js';
import { MediaController } from './media/media.controller.js';
import { MediaService } from './media/media.service.js';
import { CohostsController } from './cohosts/cohosts.controller.js';
import { CohostsRepository } from './cohosts/cohosts.repository.js';
import { CohostsService } from './cohosts/cohosts.service.js';
import { WishesController } from './wishes/wishes.controller.js';
import { WishesRepository } from './wishes/wishes.repository.js';
import { WishesService } from './wishes/wishes.service.js';
import { EventsController } from './events.controller.js';
import { EventsRepository } from './events.repository.js';
import { EventsService } from './events.service.js';
import { EventLinkController, InvitePageController, PublishController, RegisterController } from './invites/invites.controller.js';
import { InvitesRepository } from './invites/invites.repository.js';
import { InvitesService } from './invites/invites.service.js';
import { RepliesController } from './replies/replies.controller.js';
import { RepliesRepository } from './replies/replies.repository.js';
import { RepliesService } from './replies/replies.service.js';
import { PhotoProcessor } from './photos/photo-processor.js';
import { EventPhotosController, PhotoFilesController } from './photos/photos.controller.js';
import { PhotosRepository } from './photos/photos.repository.js';
import { PhotosService } from './photos/photos.service.js';
import { PhotoRetentionService } from './photos/photo-retention.service.js';

@Module({
  imports: [PartnersModule, PaymentsModule],
  controllers: [
    EventsController,
    EventPhotosController,
    PhotoFilesController,
    EventLinkController,
    PublishController,
    RegisterController,
    InvitePageController,
    RepliesController,
    CohostsController,
    WishesController,
    MediaController,
    BudgetController,
    TasksController,
    ShareController,
    CardController,
  ],
  providers: [
    EventsService,
    EventsRepository,
    PhotosService,
    PhotoRetentionService,
    PhotosRepository,
    PhotoProcessor,
    InvitesService,
    InvitesRepository,
    RepliesService,
    RepliesRepository,
    CohostsService,
    CohostsRepository,
    WishesService,
    WishesRepository,
    MediaService,
    PlannerService,
    ShareService,
    CardService,
  ],
})
export class EventsModule {}
