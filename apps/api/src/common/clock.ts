import { Injectable } from '@nestjs/common';

/** Current time, injectable so tests can move it (OTP expiry, rate windows). */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}
