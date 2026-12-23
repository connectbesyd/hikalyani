import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
import type { User } from '../users/users.repository.js';

/** A6: the platform team. Admins are named by email in ADMIN_EMAILS. */
@Injectable()
export class AdminService {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isAdmin(email: string): boolean {
    return this.config.adminEmails.includes(email.toLowerCase());
  }

  /** Everyone else gets the same answer as for a page that does not exist. */
  assert(user: User): void {
    if (!this.isAdmin(user.email)) throw new ForbiddenException('Only the platform team can do this.');
  }
}
