import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, OidcAccountResolver, type OidcProfile } from '@nestjs/authentication';
import { Clock } from '../common/clock.js';
import { UsersRepository } from '../users/users.repository.js';
import { normalizeEmail } from './email.js';

/**
 * Maps a Google identity to our user, by email. Safe to match an existing account
 * by address: Google verified it, and email-code sign-in proves the same address.
 */
@Injectable()
export class GoogleAccountResolver extends OidcAccountResolver {
  constructor(
    private readonly users: UsersRepository,
    private readonly clock: Clock,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('oidc', this);
  }

  async resolveUser(profile: OidcProfile) {
    if (!profile.email || !profile.emailVerified) return null;
    const email = normalizeEmail(profile.email);
    if (!email) return null;
    const { user } = await this.users.upsertOnSignIn(email, this.clock.now());
    return { id: user.id };
  }
}
