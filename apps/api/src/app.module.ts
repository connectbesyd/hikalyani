import { Module } from '@nestjs/common';
import { AuthenticationModule, google } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { InMemoryDisk, LocalDisk, S3Disk, StorageModule } from '@nestjs/storage';
import { ThrottlerModule } from '@nestjs/throttler';
import { PaymentsModule } from './payments/payments.module.js';
import { AuthModule } from './auth/auth.module.js';
import { EventsModule } from './events/events.module.js';
import { PartnersModule } from './partners/partners.module.js';
import { APP_CONFIG, type AppConfig } from './config.js';
import { AppConfigModule } from './config.module.js';
import { createDatabase } from './db/create-database.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [
    AppConfigModule,
    DrizzleModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: async (config: AppConfig) => ({ db: await createDatabase(config.databaseUrl) }),
    }),
    AuthenticationModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        session: {
          absoluteTtl: '30d',
          idleTtl: '7d',
          trustedOrigins: [config.webOrigin],
          metadata: (req) => ({ userAgent: req.headers['user-agent'] }),
        },
        // Sign in with Google. The web app proxies /api, so the callback lives on the web origin.
        oidc: {
          callbackUrl: `${config.webOrigin}/api/auth/oidc/:provider/callback`,
          redirectAfterLogin: config.webOrigin,
          providers: (name) => (name === 'google' && config.google ? google(config.google) : null),
        },
      }),
    }),
    StorageModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        disks: {
          photos: photoDisk(config.storage),
        },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    AuthModule,
    PaymentsModule,
    EventsModule,
    PartnersModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

/** The disk the photos live on: R2 or S3 when deployed, a folder while developing, memory in tests. */
function photoDisk(storage: AppConfig['storage']) {
  switch (storage.driver) {
    case 'memory':
      return new InMemoryDisk();
    case 'local':
      return new LocalDisk({ root: storage.root });
    case 's3':
      return new S3Disk({
        bucket: storage.bucket,
        region: storage.region,
        ...(storage.endpoint ? { endpoint: storage.endpoint } : {}),
        credentials: { accessKeyId: storage.accessKeyId, secretAccessKey: storage.secretAccessKey },
      });
  }
}
