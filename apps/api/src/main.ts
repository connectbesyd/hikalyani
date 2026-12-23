import './load-env.js'; // first: sets process.env before any module reads it
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './configure-app.js';
import { loadConfig } from './config.js';

async function bootstrap() {
  const config = loadConfig();
  // rawBody: Razorpay signs its webhooks over the exact bytes it sends.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  // Behind the web app's proxy and the host's, the visitor's address is in X-Forwarded-For; the rate limits need it.
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);
  configureApp(app);
  await app.listen(config.port, '0.0.0.0');
  // Hosting comes first (Google needs the site address); until the keys are set, the site works but nobody can sign in.
  if (config.isProduction && !config.google && !config.emailSignIn) {
    new Logger('Auth').warn('Sign-in is off: set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to turn on Google sign-in.');
  }
}
await bootstrap();
