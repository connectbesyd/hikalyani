import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';

/** Shared by main.ts and the e2e tests, so both run the same app. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
