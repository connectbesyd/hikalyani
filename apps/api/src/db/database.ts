import type { PgAsyncDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { defineRelations } from 'drizzle-orm';
import * as schema from './schema.js';

export const relations = defineRelations(schema, () => ({}));

/**
 * The injected database. Typed on the shared async Postgres base so the app
 * runs on node-postgres and the tests on PGlite with the same code.
 */
export type Database = PgAsyncDatabase<PgQueryResultHKT, typeof relations>;

/** Drizzle wraps the driver's error: walk the causes for Postgres' unique violation. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
}
