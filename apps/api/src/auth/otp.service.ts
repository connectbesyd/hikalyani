import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, gt, gte, isNull, lt, sql } from 'drizzle-orm';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { Clock } from '../common/clock.js';
import type { Database } from '../db/database.js';
import { otpChallenges } from '../db/schema.js';
import { normalizeEmail } from './email.js';
import { MailSender } from './mail.sender.js';

export const OTP_RULES = {
  codeLength: 6,
  ttlMs: 10 * 60_000, // email can take a minute or two to arrive
  maxAttempts: 5,
  resendCooldownMs: 30_000,
  maxSendsPerHour: 5,
} as const;

export interface OtpRequested {
  email: string;
  expiresInSeconds: number;
  resendInSeconds: number;
  /** Development only (OTP_DEV_ECHO=true): the code, so it can be typed in without email. */
  devCode?: string;
}

/** Same answer for every failed check, so a caller learns nothing from it. */
const INVALID_CODE = 'The code is incorrect or has expired. Request a new code.';

@Injectable()
export class OtpService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mail: MailSender,
    private readonly clock: Clock,
  ) {}

  /** A1: emails a sign-in code. */
  async request(rawEmail: string): Promise<OtpRequested> {
    const email = normalizeEmail(rawEmail);
    if (!email) throw new BadRequestException('Enter a valid email address.');

    const now = this.clock.now();
    const code = randomInt(0, 10 ** OTP_RULES.codeLength)
      .toString()
      .padStart(OTP_RULES.codeLength, '0');

    await this.db.transaction(async (tx) => {
      // One request per email at a time, so the limits below can't be raced.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);

      const hourAgo = new Date(now.getTime() - 3_600_000);
      const [recent] = await tx
        .select({ sends: count(), last: sql<Date | string | null>`max(${otpChallenges.createdAt})` })
        .from(otpChallenges)
        .where(and(eq(otpChallenges.email, email), gte(otpChallenges.createdAt, hourAgo)));

      if (recent.sends >= OTP_RULES.maxSendsPerHour) {
        throw tooMany('Too many codes requested for this email. Try again in an hour.', 3600);
      }
      if (recent.last) {
        const waitMs = new Date(recent.last).getTime() + OTP_RULES.resendCooldownMs - now.getTime();
        if (waitMs > 0) {
          const seconds = Math.ceil(waitMs / 1000);
          throw tooMany(`Wait ${seconds} seconds before requesting another code.`, seconds);
        }
      }

      // A new code replaces any earlier one.
      await tx
        .update(otpChallenges)
        .set({ consumedAt: now })
        .where(and(eq(otpChallenges.email, email), isNull(otpChallenges.consumedAt)));
      await tx.insert(otpChallenges).values({
        email,
        codeHash: this.hash(email, code),
        createdAt: now,
        expiresAt: new Date(now.getTime() + OTP_RULES.ttlMs),
      });
    });

    // Outside the transaction: never hold a connection while calling out.
    await this.mail.sendSignInCode(email, code);

    return {
      email,
      expiresInSeconds: OTP_RULES.ttlMs / 1000,
      resendInSeconds: OTP_RULES.resendCooldownMs / 1000,
      ...(this.config.otpDevEcho ? { devCode: code } : {}),
    };
  }

  /**
   * A1: checks a code. Returns the normalised email when it matches; the
   * code is then spent. Throws 400 otherwise, the same way for every reason.
   */
  async verify(rawEmail: string, code: string): Promise<string> {
    const email = normalizeEmail(rawEmail);
    if (!email) throw new BadRequestException(INVALID_CODE);
    const now = this.clock.now();

    // Count the attempt first, in one conditional statement, so parallel
    // guesses can't exceed the limit.
    const [challenge] = await this.db
      .update(otpChallenges)
      .set({ attempts: sql`${otpChallenges.attempts} + 1` })
      .where(
        and(
          eq(
            otpChallenges.id,
            this.db
              .select({ id: otpChallenges.id })
              .from(otpChallenges)
              .where(and(eq(otpChallenges.email, email), isNull(otpChallenges.consumedAt)))
              .orderBy(desc(otpChallenges.createdAt))
              .limit(1),
          ),
          isNull(otpChallenges.consumedAt),
          gt(otpChallenges.expiresAt, now),
          lt(otpChallenges.attempts, OTP_RULES.maxAttempts),
        ),
      )
      .returning();

    if (!challenge || !this.matches(challenge.codeHash, email, code)) {
      throw new BadRequestException(INVALID_CODE);
    }

    // Spend it: of two requests with the right code, only one gets the row.
    const [spent] = await this.db
      .update(otpChallenges)
      .set({ consumedAt: now })
      .where(and(eq(otpChallenges.id, challenge.id), isNull(otpChallenges.consumedAt)))
      .returning({ id: otpChallenges.id });
    if (!spent) throw new BadRequestException(INVALID_CODE);

    return email;
  }

  private hash(email: string, code: string): string {
    return createHmac('sha256', this.config.otpSecret).update(`${email}:${code}`).digest('hex');
  }

  private matches(storedHash: string, email: string, code: string): boolean {
    const given = Buffer.from(this.hash(email, code), 'hex');
    const stored = Buffer.from(storedHash, 'hex');
    return given.length === stored.length && timingSafeEqual(given, stored);
  }
}

function tooMany(message: string, retryAfterSeconds: number): HttpException {
  return new HttpException(
    { statusCode: HttpStatus.TOO_MANY_REQUESTS, message, retryAfterSeconds },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
