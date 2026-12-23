import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, getColumns, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { users, type UserRow } from '../db/schema.js';

/** What the rest of the app (and the API) sees of a user. */
export interface User {
  id: string;
  email: string;
  createdAt: Date;
}

function toUser(row: UserRow): User {
  return { id: row.id, email: row.email, createdAt: row.createdAt };
}

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findById(id: string): Promise<User | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ? toUser(row) : null;
  }

  /**
   * Signs an email address in: creates the user on first sign-in (sign-up and
   * sign-in are the same step). One statement, so two concurrent first
   * sign-ins can't create two users.
   */
  async upsertOnSignIn(email: string, at: Date): Promise<{ user: User; isNew: boolean }> {
    const [row] = await this.db
      .insert(users)
      .values({ email, createdAt: at, lastSignInAt: at })
      .onConflictDoUpdate({ target: users.email, set: { lastSignInAt: at } })
      // xmax = 0 only on a row this statement inserted, not on one it updated.
      .returning({ ...getColumns(users), isNew: sql<boolean>`(xmax = 0)` });
    const { isNew, ...user } = row;
    return { user: toUser(user), isNew };
  }
}
