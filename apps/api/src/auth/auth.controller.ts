import { Body, Controller, Get, HttpCode, Inject, NotFoundException, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { CurrentUser, Public, SignInService } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AdminService } from '../admin/admin.service.js';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { Clock } from '../common/clock.js';
import { UsersRepository, type User } from '../users/users.repository.js';
import { requestOtpSchema, verifyOtpSchema, type RequestOtp, type VerifyOtp } from './auth.schemas.js';
import { OtpService } from './otp.service.js';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(
    private readonly otp: OtpService,
    private readonly users: UsersRepository,
    private readonly signInService: SignInService,
    private readonly clock: Clock,
    private readonly admin: AdminService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Email codes are for development and testing; in production people sign in with Google. */
  private emailSignInOn() {
    if (!this.config.emailSignIn) throw new NotFoundException('Sign in with Google.');
  }

  /** A1 step 1: email a sign-in code. */
  @Public()
  @Post('otp/request')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  requestOtp(@Body({ schema: requestOtpSchema }) body: RequestOtp) {
    this.emailSignInOn();
    return this.otp.request(body.email);
  }

  /** A1 step 2: check the code, create the account on first sign-in, start the session. */
  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async verifyOtp(@Body({ schema: verifyOtpSchema }) body: VerifyOtp) {
    this.emailSignInOn();
    const email = await this.otp.verify(body.email, body.code);
    const { user, isNew } = await this.users.upsertOnSignIn(email, this.clock.now());
    await this.signInService.signIn(user.id, { method: 'otp' }); // sets the session cookie
    return { user: { ...user, isAdmin: this.admin.isAdmin(user.email) }, isNewUser: isNew };
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return { user: { ...user, isAdmin: this.admin.isAdmin(user.email) } };
  }

  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    if (!(await this.signInService.signOut())) throw new UnauthorizedException();
  }
}
