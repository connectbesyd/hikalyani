import { Module } from '@nestjs/common';
import { PartnersModule } from '../partners/partners.module.js';
import { Clock } from '../common/clock.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthController } from './auth.controller.js';
import { DrizzleOidcStateStore } from './drizzle-oidc-state.store.js';
import { DrizzleSessionStore } from './drizzle-session.store.js';
import { GoogleAccountResolver } from './google.resolver.js';
import { OidcController } from './oidc.controller.js';
import { OtpService } from './otp.service.js';
import { SessionAuth } from './session.auth.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { ConsoleMailSender, MailSender, ResendMailSender } from './mail.sender.js';

@Module({
  imports: [PartnersModule],
  controllers: [AuthController, OidcController],
  providers: [
    OtpService,
    GoogleAccountResolver,
    UsersRepository,
    DrizzleSessionStore,
    DrizzleOidcStateStore,
    SessionAuth,
    Clock,
    {
      provide: MailSender,
      inject: [APP_CONFIG],
      // Real email when Resend is set up (always, in production); the log while developing.
      useFactory: (config: AppConfig) => (config.mail ? new ResendMailSender(config.mail) : new ConsoleMailSender()),
    },
  ],
})
export class AuthModule {}
