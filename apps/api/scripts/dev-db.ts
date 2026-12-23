/**
 * Runs a local Postgres for development, with no install: data lives in
 * apps/api/.data/postgres and survives restarts. Stop it with Ctrl+C.
 *
 *   npm run db
 */
import { existsSync } from 'node:fs';
import EmbeddedPostgres from 'embedded-postgres';

const PORT = 5433;
const DATABASE = 'hikalyani';
const dataDir = './.data/postgres';

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port: PORT,
  persistent: true,
  // UTF-8, or Malayalam can't be stored. Without this, Windows creates the
  // database in its own codepage (WIN1252).
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});

const firstRun = !existsSync(`${dataDir}/PG_VERSION`);
if (firstRun) await pg.initialise();
await pg.start();
if (firstRun) await pg.createDatabase(DATABASE);

console.log(`Postgres ready: postgres://postgres:postgres@localhost:${PORT}/${DATABASE}`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
