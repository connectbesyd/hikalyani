import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { AuthenticationStorage, type OidcStateStore, type OidcTransaction } from '@nestjs/authentication';
import { eq, lt } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { oidcStates } from '../db/schema.js';

/** Keeps "Sign in with Google" logins in progress in Postgres, so a restart or a second server does not lose them. */
@Injectable()
export class DrizzleOidcStateStore implements OidcStateStore {
  constructor(@InjectDrizzle() private readonly db: Database, storage: AuthenticationStorage) {
    storage.registerSource({ oidcStates: this });
  }

  async saveOidcState(transaction: OidcTransaction): Promise<void> {
    // Anyone can start a login, so drop the expired ones as new ones arrive: the table stays small.
    await this.db.delete(oidcStates).where(lt(oidcStates.expiresAt, new Date()));
    await this.db.insert(oidcStates).values({
      state: transaction.state,
      data: JSON.parse(JSON.stringify(transaction)) as Record<string, unknown>,
      expiresAt: transaction.expiresAt,
    });
  }

  /** One use only: the row is deleted as it is read. */
  async consumeOidcState(state: string): Promise<OidcTransaction | undefined> {
    const [row] = await this.db.delete(oidcStates).where(eq(oidcStates.state, state)).returning();
    if (!row || row.expiresAt.getTime() < Date.now()) return undefined;
    const data = row.data as unknown as OidcTransaction & { createdAt: string; expiresAt: string };
    return { ...data, createdAt: new Date(data.createdAt), expiresAt: new Date(data.expiresAt) };
  }
}
