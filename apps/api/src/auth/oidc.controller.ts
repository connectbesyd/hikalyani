import { Controller, Get, Inject, Param, Query, Redirect } from '@nestjs/common';
import { OidcService, Public } from '@nestjs/authentication';
import { APP_CONFIG, type AppConfig } from '../config.js';

/** Sign in with Google: /auth/oidc/google/login redirects out, the callback brings the browser back. */
@Public()
@Controller('auth')
export class OidcController {
  constructor(
    private readonly oidc: OidcService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Which sign-in buttons the web app should show. */
  @Get('providers')
  providers() {
    return { google: this.config.google !== null, email: this.config.emailSignIn };
  }

  @Get('oidc/:provider/login')
  @Redirect()
  login(@Param('provider') provider: string) {
    return this.oidc.start(provider);
  }

  @Get('oidc/:provider/callback')
  @Redirect()
  async callback(@Param('provider') provider: string, @Query() query: Record<string, string>) {
    try {
      return await this.oidc.finish(provider, query);
    } catch {
      // Cancelled at Google, expired, or refused (unverified email): back to sign-in with a note.
      return { url: `${this.config.webOrigin}/sign-in?error=google` };
    }
  }
}
