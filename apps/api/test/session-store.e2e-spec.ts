import { AuthenticationStorage, type SessionRecord, type SessionStore } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { sql } from 'drizzle-orm';
import { DrizzleSessionStore } from '../src/auth/drizzle-session.store.js';
import { createDatabase } from '../src/db/create-database.js';
import type { Database } from '../src/db/database.js';
import { users } from '../src/db/schema.js';

/**
 * The package's own contract for session stores, run on our Postgres store.
 * The contract's user ids are `user-<uuid>` and sessions reference real
 * users, so the wrapper maps the ids to uuids and creates the user first.
 */
let db: Database;
beforeAll(async () => {
  db = await createDatabase('pglite://memory');
});

const toDb = (userId: string) => userId.replace(/^user-/, '');
const fromDb = (r: SessionRecord): SessionRecord => ({ ...r, userId: `user-${r.userId}` });

function contractView(store: DrizzleSessionStore): SessionStore {
  return {
    getSession: async (id) => {
      const r = await store.getSession(id);
      return r && fromDb(r);
    },
    createSession: async (record) => {
      const userId = toDb(record.userId);
      await db.insert(users).values({ id: userId, email: `${userId}@example.com` }).onConflictDoNothing();
      return store.createSession({ ...record, userId });
    },
    touchSession: (id, at) => store.touchSession(id, at),
    deleteSession: (id) => store.deleteSession(id),
    listUserSessions: async (userId) => (await store.listUserSessions(toDb(userId))).map(fromDb),
    deleteUserSessions: (userId) => store.deleteUserSessions(toDb(userId)),
  };
}

const cases = authenticationStoreContract(
  async () => {
    await db.execute(sql`truncate sessions, users cascade`);
    return { sessions: contractView(new DrizzleSessionStore(db, new AuthenticationStorage())) };
  },
  { contracts: ['sessions'], concurrent: true },
);

describe('DrizzleSessionStore meets the @nestjs/authentication session contract', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    await c.run();
  });
});
