import { Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Database } from './database.js';
import { relations } from './database.js';

const MIGRATIONS = { migrationsFolder: './drizzle' };

/**
 * Connects and applies pending migrations, so the schema is current before
 * the first request. `pglite://memory` gives an in-process Postgres (tests).
 */
export async function createDatabase(url: string): Promise<Database> {
  if (url === 'pglite://memory') {
    const { PGlite } = await import('@electric-sql/pglite');
    const { drizzle } = await import('drizzle-orm/pglite');
    const { migrate } = await import('drizzle-orm/pglite/migrator');
    const db = drizzle({ client: new PGlite(), relations });
    await migrate(db, MIGRATIONS);
    return db as unknown as Database;
  }

  const { drizzle } = await import('drizzle-orm/node-postgres');
  const { migrate } = await import('drizzle-orm/node-postgres/migrator');
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    connectionString: url,
    // A free database may sleep when idle and drop its connections: keep few, retire idle ones early.
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    keepAlive: true,
  });
  // A dropped idle connection must be logged and replaced, never crash the server.
  pool.on('error', (error) => new Logger('Database').warn(`Idle connection lost: ${error.message}`));
  const db = drizzle({ client: pool, relations });
  await assertUtf8(db);
  await migrate(db, MIGRATIONS);
  new Logger('Database').log(`Connected, migrations applied`);
  return db as unknown as Database;
}

/** Names and messages need a UTF-8 database; refuse to start on any other encoding. */
async function assertUtf8(db: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> }) {
  const result = (await db.execute(sql`select current_setting('server_encoding') as encoding`)) as {
    rows: { encoding: string }[];
  };
  const encoding = result.rows[0]?.encoding;
  if (encoding !== 'UTF8') {
    throw new Error(
      `The database uses ${encoding} encoding; it must be UTF8 to store names in any script. ` +
        'Recreate it with UTF8 (for local development: stop the database, delete apps/api/.data and run npm run db).',
    );
  }
}
